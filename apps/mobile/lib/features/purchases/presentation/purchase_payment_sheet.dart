import 'package:flutter/material.dart';

import '../../../core/domain/payment_method.dart';
import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_radius.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/money_formatter.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/primary_button.dart';
import '../domain/purchase_orders.dart';

/// "Registrar pago" of an order: method, amount (the balance by default),
/// reference and, for cash with the drawer open, "Pagar desde caja".
class PurchasePaymentSheet extends StatefulWidget {
  const PurchasePaymentSheet({
    required this.order,
    required this.methods,
    this.cashSessionId,
    super.key,
  });

  final PurchaseOrder order;

  /// The active methods of the business.
  final List<PaymentMethod> methods;

  /// The open session the cash can come out of; `null` hides the option
  /// (closed drawer or no `cash.movement`).
  final String? cashSessionId;

  /// The payment to record, or `null` if the sheet was closed.
  static Future<PurchasePaymentDraft?> show(
    BuildContext context, {
    required PurchaseOrder order,
    required List<PaymentMethod> methods,
    String? cashSessionId,
  }) {
    final AppLocalizations l10n = context.l10n;
    return AppBottomSheet.show<PurchasePaymentDraft>(
      context: context,
      title: l10n.purchasePaymentTitle,
      subtitle: l10n.purchasePaymentSubtitle(
        order.displayNumber,
        MoneyFormatter.format(order.balance),
      ),
      builder: (BuildContext sheetContext) => PurchasePaymentSheet(
        order: order,
        methods: methods,
        cashSessionId: cashSessionId,
      ),
    );
  }

  @override
  State<PurchasePaymentSheet> createState() => _PurchasePaymentSheetState();
}

class _PurchasePaymentSheetState extends State<PurchasePaymentSheet> {
  late PaymentMethod? _method = widget.methods.firstOrNull;
  late final TextEditingController _amount = TextEditingController(
    text: MoneyFormatter.amountOnly(widget.order.balance),
  );
  final TextEditingController _reference = TextEditingController();
  bool _fromCash = true;

  @override
  void dispose() {
    _amount.dispose();
    _reference.dispose();
    super.dispose();
  }

  bool get _canUseDrawer =>
      (_method?.isCash ?? false) && widget.cashSessionId != null;

  void _submit() {
    final PaymentMethod? method = _method;
    if (method == null) return;
    Navigator.of(context).pop(
      PurchasePaymentDraft(
        method: method,
        amount: MoneyFormatter.tryParse(_amount.text) ?? 0,
        reference: _reference.text,
        fromCashSessionId: _canUseDrawer && _fromCash
            ? widget.cashSessionId
            : null,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final PaymentMethod? method = _method;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(l10n.purchasePaymentMethod, style: AppTextStyles.bodyStrong),
          const SizedBox(height: AppSpacing.sm),
          Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.sm,
            children: <Widget>[
              for (final PaymentMethod option in widget.methods)
                ChoiceChip(
                  label: Text(option.name),
                  selected: option.id == method?.id,
                  onSelected: (_) => setState(() => _method = option),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          TextField(
            controller: _amount,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(
              labelText: l10n.purchasePaymentAmount,
              prefixText: '${MoneyFormatter.currencySymbol} ',
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          TextField(
            controller: _reference,
            decoration: InputDecoration(
              labelText: (method?.requiresReference ?? false)
                  ? l10n.purchasePaymentReference
                  : l10n.purchasePaymentReferenceOptional,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
            ),
          ),
          if (_canUseDrawer) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Row(
              children: <Widget>[
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        l10n.purchasePaymentFromCash,
                        style: AppTextStyles.bodyStrong,
                      ),
                      Text(
                        l10n.purchasePaymentFromCashHint,
                        style: AppTextStyles.captionSmall,
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Switch(
                  value: _fromCash,
                  onChanged: (bool value) => setState(() => _fromCash = value),
                ),
              ],
            ),
          ],
          const SizedBox(height: AppSpacing.lg),
          PrimaryButton(
            label: l10n.purchasePaymentSave,
            icon: Icons.payments_outlined,
            onPressed: method == null ? null : _submit,
          ),
        ],
      ),
    );
  }
}
