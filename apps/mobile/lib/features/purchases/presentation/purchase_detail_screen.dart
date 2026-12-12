import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/domain/payment_method.dart';
import '../../../core/error/failure.dart';
import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/utils/money_formatter.dart';
import '../../../core/utils/result.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/key_value_row.dart';
import '../../../core/widgets/primary_button.dart';
import '../../../core/widgets/screen_header.dart';
import '../../../core/widgets/secondary_button.dart';
import '../../../core/widgets/tinted_banner.dart';
import '../../auth/domain/entities/session_info.dart';
import '../../auth/presentation/cubit/session_cubit.dart';
import '../domain/purchase_orders.dart';
import 'purchase_detail_cubit.dart';
import 'purchase_payment_sheet.dart';
import 'purchase_view_data.dart';

/// One purchase order: its products (received of ordered), deliveries and
/// totals, with the actions its status and the user's permissions allow.
class PurchaseDetailScreen extends StatefulWidget {
  const PurchaseDetailScreen({
    required this.onBack,
    required this.onEdit,
    required this.onReceive,
    this.openCashSessionId,
    this.onPaidFromCash,
    super.key,
  });

  final VoidCallback onBack;

  /// Opens the draft in the form; the order reloads when it comes back.
  final Future<void> Function(PurchaseOrder order) onEdit;

  /// "Recibir mercadería"; the order reloads when it comes back.
  final Future<void> Function(PurchaseOrder order) onReceive;

  /// The open drawer session a cash payment can come out of, `null` when
  /// the drawer is closed; `null` itself without `cash.movement`.
  final String? Function()? openCashSessionId;

  /// After a payment came out of the drawer (its expected cash changed).
  final VoidCallback? onPaidFromCash;

  @override
  State<PurchaseDetailScreen> createState() => _PurchaseDetailScreenState();
}

class _PurchaseDetailScreenState extends State<PurchaseDetailScreen> {
  @override
  void initState() {
    super.initState();
    context.read<PurchaseDetailCubit>().load();
  }

  void _toast(String message) =>
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));

  Future<void> _then(Future<void> navigation) async {
    await navigation;
    if (mounted) await context.read<PurchaseDetailCubit>().load();
  }

  Future<void> _confirm(PurchaseOrder order) async {
    final String done = context.l10n.purchaseConfirmedDone(order.displayNumber);
    if (await context.read<PurchaseDetailCubit>().confirm()) _toast(done);
  }

  Future<void> _cancel(PurchaseOrder order) async {
    final AppLocalizations l10n = context.l10n;
    final PurchaseDetailCubit cubit = context.read<PurchaseDetailCubit>();
    final bool closing = order.status == PurchaseStatus.partiallyReceived;
    final String action = closing
        ? l10n.purchaseDetailClose
        : l10n.purchaseDetailCancel;
    final TextEditingController reason = TextEditingController();
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (BuildContext dialogContext) => AlertDialog(
        title: Text(action),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              closing
                  ? l10n.purchaseDetailCloseConfirm(order.displayNumber)
                  : l10n.purchaseDetailCancelConfirm(order.displayNumber),
            ),
            const SizedBox(height: AppSpacing.md),
            TextField(
              controller: reason,
              textCapitalization: TextCapitalization.sentences,
              decoration: InputDecoration(
                labelText: l10n.purchaseDetailReasonLabel,
              ),
            ),
          ],
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(l10n.commonBack),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            style: TextButton.styleFrom(foregroundColor: AppColors.errorText),
            child: Text(action),
          ),
        ],
      ),
    );
    final String text = reason.text;
    reason.dispose();
    if (!(confirmed ?? false) || !mounted) return;
    if (await cubit.cancel(reason: text)) {
      _toast(
        closing
            ? l10n.purchaseDetailClosedDone
            : l10n.purchaseDetailCancelledDone,
      );
    }
  }

  Future<void> _pay(PurchaseOrder order) async {
    final AppLocalizations l10n = context.l10n;
    final PurchaseDetailCubit cubit = context.read<PurchaseDetailCubit>();
    final Result<List<PaymentMethod>> methods = await cubit.paymentMethods();
    if (!mounted) return;
    final List<PaymentMethod> active = methods.valueOrNull ?? <PaymentMethod>[];
    if (active.isEmpty) {
      _toast(
        methods.failureOrNull?.localizedMessage(l10n) ??
            l10n.purchasePaymentNoMethods,
      );
      return;
    }
    final PurchasePaymentDraft? draft = await PurchasePaymentSheet.show(
      context,
      order: order,
      methods: active,
      cashSessionId: widget.openCashSessionId?.call(),
    );
    if (draft == null || !mounted) return;
    if (await cubit.pay(draft)) {
      _toast(l10n.purchasePaidDone(MoneyFormatter.format(draft.amount)));
      if (draft.fromCashSessionId != null) widget.onPaidFromCash?.call();
    }
  }

  Future<void> _share(PurchaseOrder order) async {
    final AppLocalizations l10n = context.l10n;
    final Failure? failure = await context.read<PurchaseDetailCubit>().share(
      purchaseOrderMessage(l10n, order),
    );
    if (failure != null && mounted) _toast(failure.localizedMessage(l10n));
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final SessionInfo session = context.watch<SessionCubit>().state;

    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<PurchaseDetailCubit, PurchaseDetailState>(
          listenWhen:
              (PurchaseDetailState previous, PurchaseDetailState current) =>
                  current.failure != null &&
                  previous.failure != current.failure &&
                  current.status == PurchaseDetailStatus.ready,
          listener: (BuildContext context, PurchaseDetailState state) =>
              _toast(state.failure!.localizedMessage(l10n)),
          builder: (BuildContext context, PurchaseDetailState state) {
            final PurchaseOrder? order = state.order;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    AppSpacing.xl,
                    AppSpacing.pageHorizontal,
                    0,
                  ),
                  child: PushedScreenHeader(
                    title: order?.displayNumber ?? l10n.purchasesTitle,
                    subtitle: order?.supplier.name,
                    onBack: widget.onBack,
                    trailing: order == null || order.lines.isEmpty
                        ? null
                        : IconButton(
                            tooltip: l10n.purchaseDetailShare,
                            onPressed: () => _share(order),
                            icon: const Icon(Icons.send_outlined),
                          ),
                  ),
                ),
                Expanded(child: _body(context, state)),
                if (order != null)
                  _Actions(
                    order: order,
                    isBusy: state.isBusy,
                    session: session,
                    onEdit: () => _then(widget.onEdit(order)),
                    onConfirm: () => _confirm(order),
                    onReceive: () => _then(widget.onReceive(order)),
                    onCancel: () => _cancel(order),
                    onPay: () => _pay(order),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _body(BuildContext context, PurchaseDetailState state) {
    final AppLocalizations l10n = context.l10n;
    final PurchaseOrder? order = state.order;
    if (state.status == PurchaseDetailStatus.loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (order == null) {
      return Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: EmptyStateView(
          icon: Icons.receipt_long_outlined,
          title: l10n.purchasesLoadFailed,
          message: state.failure?.localizedMessage(l10n) ?? '',
        ),
      );
    }
    final Map<String, PurchaseOrderLine> linesById =
        <String, PurchaseOrderLine>{
          for (final PurchaseOrderLine line in order.lines) line.id: line,
        };

    return RefreshIndicator(
      onRefresh: context.read<PurchaseDetailCubit>().load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.pageHorizontal,
          AppSpacing.lg,
          AppSpacing.pageHorizontal,
          AppSpacing.xxl,
        ),
        children: <Widget>[
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Wrap(
                  spacing: AppSpacing.sm,
                  runSpacing: AppSpacing.sm,
                  children: <Widget>[
                    order.statusPill(l10n),
                    if (!order.isDraft &&
                        order.status != PurchaseStatus.cancelled)
                      order.paymentStatus.pill(l10n),
                  ],
                ),
                const SizedBox(height: AppSpacing.md),
                KeyValueRow(
                  label: l10n.purchaseDetailBranch,
                  value: order.branchName,
                ),
                KeyValueRow(
                  label: l10n.purchaseDetailCreated,
                  value: DateFormatter.shortDateTime(order.createdAt),
                ),
                if (order.createdByName case final String name
                    when name.isNotEmpty)
                  KeyValueRow(label: l10n.purchaseDetailCreatedBy, value: name),
                if (order.expectedDate case final DateTime expected)
                  KeyValueRow(
                    label: l10n.purchaseFormExpectedDate,
                    value: DateFormatter.shortDate(expected),
                  ),
                if (order.dueDate case final DateTime due)
                  KeyValueRow(
                    label: l10n.purchaseFormDueDate,
                    value: DateFormatter.shortDate(due),
                  ),
                if (order.note case final String note) ...<Widget>[
                  const SizedBox(height: AppSpacing.sm),
                  Text(note, style: AppTextStyles.body),
                ],
              ],
            ),
          ),
          if (order.closedWithPending ||
              order.status == PurchaseStatus.cancelled) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            TintedBanner(
              title: order.closedWithPending
                  ? l10n.purchaseDetailClosedBanner
                  : l10n.purchaseDetailCancelledBanner,
              subtitle: order.cancelReason,
              background: order.closedWithPending
                  ? AppColors.warningSurface
                  : AppColors.errorSurface,
              foreground: order.closedWithPending
                  ? AppColors.warningText
                  : AppColors.errorText,
            ),
          ],
          const SizedBox(height: AppSpacing.lg),
          Text(l10n.purchaseFormProductsTitle, style: AppTextStyles.title),
          const SizedBox(height: AppSpacing.sm),
          for (final PurchaseOrderLine line in order.lines)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: _LineCard(order: order, line: line),
            ),
          const SizedBox(height: AppSpacing.md),
          AppCard(
            child: Column(
              children: <Widget>[
                KeyValueRow(
                  label: l10n.purchaseTotalsSubtotal,
                  value: MoneyFormatter.format(order.subtotal),
                ),
                if (order.discountAmount > 0)
                  KeyValueRow(
                    label: l10n.purchaseTotalsDiscount,
                    value: '− ${MoneyFormatter.format(order.discountAmount)}',
                  ),
                if (order.taxAmount > 0)
                  KeyValueRow(
                    label: l10n.purchaseTotalsTax,
                    value: MoneyFormatter.format(order.taxAmount),
                  ),
                KeyValueRow(
                  label: l10n.purchaseTotalsTotal,
                  value: MoneyFormatter.format(order.total),
                  emphasize: true,
                ),
                if (!order.isDraft) ...<Widget>[
                  KeyValueRow(
                    label: l10n.purchaseTotalsReceived,
                    value: MoneyFormatter.format(order.receivedAmount),
                  ),
                  if (order.paidAmount > 0)
                    KeyValueRow(
                      label: l10n.purchaseTotalsPaid,
                      value: MoneyFormatter.format(order.paidAmount),
                    ),
                  KeyValueRow(
                    label: l10n.purchaseTotalsBalance,
                    value: MoneyFormatter.format(order.balance),
                  ),
                ],
              ],
            ),
          ),
          if (order.payments.isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.lg),
            Text(l10n.purchaseDetailPaymentsTitle, style: AppTextStyles.title),
            const SizedBox(height: AppSpacing.sm),
            for (final PurchasePayment payment in order.payments)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: _PaymentCard(payment: payment),
              ),
          ],
          if (order.receipts.isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.lg),
            Text(l10n.purchaseDetailReceiptsTitle, style: AppTextStyles.title),
            const SizedBox(height: AppSpacing.sm),
            for (final PurchaseReceipt receipt in order.receipts)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        <String>[
                          DateFormatter.shortDateTime(receipt.receivedAt),
                          if (receipt.receivedByName.isNotEmpty)
                            receipt.receivedByName,
                        ].join(' · '),
                        style: AppTextStyles.bodyStrong,
                      ),
                      for (final MapEntry<String, int> entry
                          in receipt.lines.entries)
                        Text(
                          '${entry.value} × '
                          '${linesById[entry.key]?.displayName ?? ''}',
                          style: AppTextStyles.captionSmall,
                        ),
                      if (receipt.note case final String note)
                        Text(note, style: AppTextStyles.captionSmall),
                    ],
                  ),
                ),
              ),
          ],
        ],
      ),
    );
  }
}

class _Actions extends StatelessWidget {
  const _Actions({
    required this.order,
    required this.isBusy,
    required this.session,
    required this.onEdit,
    required this.onConfirm,
    required this.onReceive,
    required this.onCancel,
    required this.onPay,
  });

  final PurchaseOrder order;
  final bool isBusy;
  final SessionInfo session;
  final VoidCallback onEdit;
  final VoidCallback onConfirm;
  final VoidCallback onReceive;
  final VoidCallback onCancel;
  final VoidCallback onPay;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final bool canEdit = order.isDraft && session.can('purchase.create');
    final bool canConfirm = order.isDraft && session.can('purchase.confirm');
    final bool canReceive =
        order.canReceive &&
        order.branchId == session.branch?.id &&
        session.can('purchase.receive');
    final bool canCancel = order.canCancel && session.can('purchase.cancel');
    final bool canPay = order.canPay && session.can('purchase.pay');
    final List<Widget> actions = <Widget>[
      if (canConfirm)
        PrimaryButton(
          label: l10n.purchaseDetailConfirm,
          icon: Icons.check_rounded,
          isLoading: isBusy,
          onPressed: onConfirm,
        ),
      if (canReceive)
        PrimaryButton(
          label: l10n.purchaseDetailReceive,
          icon: Icons.move_to_inbox_rounded,
          onPressed: isBusy ? null : onReceive,
        ),
      if (canPay)
        SecondaryButton(
          label: l10n.purchaseDetailPay,
          icon: Icons.payments_outlined,
          height: 52,
          onPressed: isBusy ? null : onPay,
        ),
      if (canEdit || canCancel)
        Row(
          children: <Widget>[
            if (canEdit)
              Expanded(
                child: TextButton.icon(
                  onPressed: isBusy ? null : onEdit,
                  icon: const Icon(Icons.edit_outlined),
                  label: Text(l10n.purchaseDetailEdit),
                ),
              ),
            if (canCancel)
              Expanded(
                child: TextButton(
                  onPressed: isBusy ? null : onCancel,
                  style: TextButton.styleFrom(
                    foregroundColor: AppColors.errorText,
                  ),
                  child: Text(
                    order.status == PurchaseStatus.partiallyReceived
                        ? l10n.purchaseDetailClose
                        : l10n.purchaseDetailCancel,
                  ),
                ),
              ),
          ],
        ),
    ];
    if (actions.isEmpty) return const SizedBox.shrink();
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(top: BorderSide(color: AppColors.divider)),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.pageHorizontal,
          AppSpacing.md,
          AppSpacing.pageHorizontal,
          AppSpacing.lg,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: AppSpacing.sm,
          children: actions,
        ),
      ),
    );
  }
}

class _LineCard extends StatelessWidget {
  const _LineCard({required this.order, required this.line});

  final PurchaseOrder order;
  final PurchaseOrderLine line;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final bool complete = line.quantityPending == 0;
    return AppCard(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.md,
        AppSpacing.lg,
        AppSpacing.md,
      ),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  line.displayName,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.bodyStrong,
                ),
                Text(
                  <String>[
                    if (order.isDraft)
                      l10n.purchaseCardUnitsOrdered(line.quantityOrdered)
                    else
                      l10n.purchaseDetailLineUnits(
                        line.quantityReceived,
                        line.quantityOrdered,
                      ),
                    l10n.purchaseDetailUnitCost(
                      MoneyFormatter.format(line.unitCost),
                    ),
                  ].join(' · '),
                  style: AppTextStyles.captionSmall.copyWith(
                    color: !order.isDraft && complete
                        ? AppColors.successTextStrong
                        : null,
                  ),
                ),
                if ((line.effectiveUnitCost - line.unitCost).abs() >= 0.01)
                  Text(
                    l10n.purchaseDetailEffectiveCost(
                      MoneyFormatter.format(line.effectiveUnitCost),
                    ),
                    style: AppTextStyles.captionSmall,
                  ),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Text(
            MoneyFormatter.format(line.lineTotal),
            style: AppTextStyles.bodyStrong,
          ),
        ],
      ),
    );
  }
}

class _PaymentCard extends StatelessWidget {
  const _PaymentCard({required this.payment});

  final PurchasePayment payment;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return AppCard(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.md,
        AppSpacing.lg,
        AppSpacing.md,
      ),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  <String>[
                    payment.methodName,
                    if (payment.fromCash) l10n.purchasePaymentFromCashTag,
                  ].join(' · '),
                  style: AppTextStyles.bodyStrong,
                ),
                Text(
                  <String>[
                    DateFormatter.shortDateTime(payment.paidAt),
                    if (payment.paidByName.isNotEmpty) payment.paidByName,
                  ].join(' · '),
                  style: AppTextStyles.captionSmall,
                ),
                if (payment.reference case final String reference)
                  Text(
                    l10n.purchasePaymentReferenceValue(reference),
                    style: AppTextStyles.captionSmall,
                  ),
                if (payment.note case final String note)
                  Text(note, style: AppTextStyles.captionSmall),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Text(
            MoneyFormatter.format(payment.amount),
            style: AppTextStyles.bodyStrong,
          ),
        ],
      ),
    );
  }
}
