import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_radius.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/utils/money_formatter.dart';
import '../../../core/utils/result.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/key_value_row.dart';
import '../../../core/widgets/labeled_field.dart';
import '../../../core/widgets/primary_button.dart';
import '../../../core/widgets/quantity_stepper.dart';
import '../../../core/widgets/screen_header.dart';
import '../../catalog/domain/entities/product.dart';
import '../../catalog/domain/entities/product_code_match.dart';
import '../../catalog/domain/entities/product_variant.dart';
import '../../catalog/presentation/scanner/barcode_camera.dart';
import '../../inventory/presentation/screens/receive_stock_screen.dart';
import '../../inventory/presentation/widgets/product_picker_sheet.dart';
import '../domain/purchase_orders.dart';
import 'purchase_form_cubit.dart';

/// "Nueva orden de compra" or the edit of a draft.
class PurchaseFormScreen extends StatefulWidget {
  const PurchaseFormScreen({
    required this.onClose,
    required this.onSaved,
    required this.onPickSupplier,
    this.canConfirm = false,
    this.onScan,
    super.key,
  });

  final VoidCallback onClose;

  /// The order as saved (confirmed too when "Guardar y confirmar").
  final ValueChanged<PurchaseOrder> onSaved;
  final PickSupplier onPickSupplier;

  /// Shows "Guardar y confirmar" (`purchase.confirm`).
  final bool canConfirm;

  /// Opens the scanner; without it there is no scan button.
  final ScanCode? onScan;

  @override
  State<PurchaseFormScreen> createState() => _PurchaseFormScreenState();
}

class _PurchaseFormScreenState extends State<PurchaseFormScreen> {
  final TextEditingController _discount = TextEditingController();
  final TextEditingController _tax = TextEditingController();
  final TextEditingController _note = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final PurchaseFormCubit cubit = context.read<PurchaseFormCubit>();
    await cubit.load();
    final PurchaseOrderDraft draft = cubit.state.draft;
    if (draft.discountAmount > 0) {
      _discount.text = MoneyFormatter.amountOnly(draft.discountAmount);
    }
    if (draft.taxAmount > 0) {
      _tax.text = MoneyFormatter.amountOnly(draft.taxAmount);
    }
    _note.text = draft.note ?? '';
  }

  @override
  void dispose() {
    _discount.dispose();
    _tax.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _pickSupplier() async {
    final PurchaseFormCubit cubit = context.read<PurchaseFormCubit>();
    final ({String id, String name})? picked = await widget.onPickSupplier(
      context,
    );
    if (picked != null) cubit.supplierPicked(id: picked.id, name: picked.name);
  }

  Future<void> _pickVariantOf(Product product) async {
    final PurchaseFormCubit cubit = context.read<PurchaseFormCubit>();
    final ProductVariant? variant = await ProductPickerSheet.pickVariant(
      context,
      product,
    );
    if (variant != null) cubit.addLine(product, variant: variant);
  }

  Future<void> _addProduct() async {
    final PurchaseFormCubit cubit = context.read<PurchaseFormCubit>();
    final PickedProduct? picked = await ProductPickerSheet.show(
      context,
      search: cubit.searchProducts,
    );
    if (picked != null) cubit.addLine(picked.product, variant: picked.variant);
  }

  Future<void> _scan(ScanCode scan) async {
    final PurchaseFormCubit cubit = context.read<PurchaseFormCubit>();
    final String? code = await scan();
    if (code == null || !mounted) return;
    switch (await cubit.addByCode(code)) {
      case Success<ProductCodeMatch>(:final ProductCodeMatch value)
          when value.variant == null && value.product.hasVariants:
        if (mounted) await _pickVariantOf(value.product);
      case Success<ProductCodeMatch>():
        break;
      case Failed<ProductCodeMatch>(:final failure):
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(failure.localizedMessage(context.l10n))),
        );
    }
  }

  Future<DateTime?> _pickDate(DateTime? current) {
    final DateTime today = DateUtils.dateOnly(DateTime.now());
    return showDatePicker(
      context: context,
      initialDate: current ?? today,
      firstDate: today.subtract(const Duration(days: 365)),
      lastDate: today.add(const Duration(days: 365 * 2)),
    );
  }

  void _onState(BuildContext context, PurchaseFormState state) {
    if (state.status == PurchaseFormStatus.saved && state.saved != null) {
      final PurchaseOrder order = state.saved!;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            order.isDraft
                ? context.l10n.purchaseFormSaved(order.displayNumber)
                : context.l10n.purchaseConfirmedDone(order.displayNumber),
          ),
        ),
      );
      widget.onSaved(order);
      return;
    }
    if (state.failure case final failure?) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(failure.localizedMessage(context.l10n))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final PurchaseFormCubit cubit = context.read<PurchaseFormCubit>();
    final ScanCode? scan = widget.onScan;

    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<PurchaseFormCubit, PurchaseFormState>(
          listenWhen: (PurchaseFormState previous, PurchaseFormState current) =>
              previous.status != current.status ||
              previous.failure != current.failure,
          listener: _onState,
          builder: (BuildContext context, PurchaseFormState state) {
            final PurchaseOrderDraft draft = state.draft;
            final PurchaseTotals totals = state.totals;
            final bool saving = state.status == PurchaseFormStatus.saving;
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
                    title: switch (state.displayNumber) {
                      final String number => l10n.purchaseFormEditTitle(number),
                      null => l10n.purchaseFormNewTitle,
                    },
                    subtitle: l10n.purchaseFormSubtitle,
                    onBack: widget.onClose,
                    isCloseAction: true,
                  ),
                ),
                Expanded(
                  child: switch (state.status) {
                    PurchaseFormStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    PurchaseFormStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.receipt_long_outlined,
                        title: l10n.purchasesLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    _ => ListView(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.pageHorizontal,
                        AppSpacing.lg,
                        AppSpacing.pageHorizontal,
                        AppSpacing.xxl,
                      ),
                      children: <Widget>[
                        LabeledField(
                          label: l10n.purchaseFormSupplierLabel,
                          child: draft.supplierId == null
                              ? OutlinedButton.icon(
                                  onPressed: _pickSupplier,
                                  icon: const Icon(
                                    Icons.local_shipping_outlined,
                                  ),
                                  label: Text(l10n.inventorySupplierPick),
                                )
                              : Align(
                                  alignment: Alignment.centerLeft,
                                  child: InputChip(
                                    avatar: const Icon(
                                      Icons.local_shipping_outlined,
                                    ),
                                    label: Text(draft.supplierName ?? ''),
                                    onPressed: _pickSupplier,
                                  ),
                                ),
                        ),
                        const SizedBox(height: AppSpacing.lg),
                        Text(
                          l10n.purchaseFormProductsTitle,
                          style: AppTextStyles.title,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        if (draft.lines.isEmpty)
                          Padding(
                            padding: const EdgeInsets.symmetric(
                              vertical: AppSpacing.lg,
                            ),
                            child: EmptyStateView(
                              icon: Icons.add_shopping_cart_rounded,
                              title: l10n.purchaseFormEmptyTitle,
                              message: l10n.purchaseFormEmptyMessage,
                            ),
                          ),
                        for (int i = 0; i < draft.lines.length; i++)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: AppSpacing.md,
                            ),
                            child: _LineCard(
                              key: ValueKey<String>(
                                '${draft.lines[i].productId}/'
                                '${draft.lines[i].variantId}',
                              ),
                              line: draft.lines[i],
                              lineTotal: totals.lineTotals[i] / 100,
                              onQuantity: (int quantity) =>
                                  cubit.quantityChanged(i, quantity),
                              onUnitCost: (double? cost) =>
                                  cubit.unitCostChanged(i, cost),
                              onDiscount: (double? discount) =>
                                  cubit.lineDiscountChanged(i, discount),
                              onRemove: () => cubit.removeLine(i),
                            ),
                          ),
                        Row(
                          children: <Widget>[
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: _addProduct,
                                icon: const Icon(Icons.add_rounded),
                                label: Text(l10n.inventoryReceiveAddProduct),
                              ),
                            ),
                            if (scan != null) ...<Widget>[
                              const SizedBox(width: AppSpacing.sm),
                              IconButton.outlined(
                                tooltip: l10n.commonScanBarcodeTooltip,
                                onPressed: () => _scan(scan),
                                icon: const Icon(Icons.qr_code_scanner_rounded),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: AppSpacing.xl),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Expanded(
                              child: _MoneyField(
                                controller: _discount,
                                label: l10n.purchaseFormDiscountLabel,
                                onChanged: cubit.discountChanged,
                              ),
                            ),
                            const SizedBox(width: AppSpacing.md),
                            Expanded(
                              child: _MoneyField(
                                controller: _tax,
                                label: l10n.purchaseFormTaxLabel,
                                onChanged: cubit.taxChanged,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.lg),
                        _DateField(
                          label: l10n.purchaseFormExpectedDate,
                          value: draft.expectedDate,
                          onPick: () async => cubit.expectedDateChanged(
                            await _pickDate(draft.expectedDate) ??
                                draft.expectedDate,
                          ),
                          onClear: () => cubit.expectedDateChanged(null),
                        ),
                        const SizedBox(height: AppSpacing.md),
                        _DateField(
                          label: l10n.purchaseFormDueDate,
                          value: draft.dueDate,
                          onPick: () async => cubit.dueDateChanged(
                            await _pickDate(draft.dueDate) ?? draft.dueDate,
                          ),
                          onClear: () => cubit.dueDateChanged(null),
                        ),
                        const SizedBox(height: AppSpacing.md),
                        LabeledField(
                          label: l10n.inventoryNoteLabel,
                          optionalText: l10n.catalogProductFormOptional,
                          child: TextField(
                            controller: _note,
                            onChanged: cubit.noteChanged,
                            maxLines: 2,
                            textCapitalization: TextCapitalization.sentences,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.lg),
                        AppCard(
                          child: Column(
                            children: <Widget>[
                              KeyValueRow(
                                label: l10n.purchaseTotalsSubtotal,
                                value: MoneyFormatter.format(
                                  totals.subtotalAmount,
                                ),
                              ),
                              if (draft.discountAmount > 0)
                                KeyValueRow(
                                  label: l10n.purchaseTotalsDiscount,
                                  value:
                                      '− ${MoneyFormatter.format(draft.discountAmount)}',
                                ),
                              if (draft.taxAmount > 0)
                                KeyValueRow(
                                  label: l10n.purchaseTotalsTax,
                                  value: MoneyFormatter.format(draft.taxAmount),
                                ),
                              KeyValueRow(
                                label: l10n.purchaseTotalsTotal,
                                value: MoneyFormatter.format(
                                  totals.totalAmount,
                                ),
                                emphasize: true,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  },
                ),
                if (state.status != PurchaseFormStatus.loading &&
                    state.status != PurchaseFormStatus.failure)
                  DecoratedBox(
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
                        children: <Widget>[
                          if (widget.canConfirm) ...<Widget>[
                            PrimaryButton(
                              label: l10n.purchaseFormSaveConfirm,
                              icon: Icons.check_rounded,
                              isLoading: saving,
                              onPressed: state.canSubmit
                                  ? () => cubit.submit(confirm: true)
                                  : null,
                            ),
                            TextButton(
                              onPressed: state.canSubmit ? cubit.submit : null,
                              child: Text(l10n.purchaseFormSaveDraft),
                            ),
                          ] else
                            PrimaryButton(
                              label: l10n.purchaseFormSaveDraft,
                              icon: Icons.save_outlined,
                              isLoading: saving,
                              onPressed: state.canSubmit ? cubit.submit : null,
                            ),
                        ],
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _MoneyField extends StatelessWidget {
  const _MoneyField({
    required this.controller,
    required this.label,
    required this.onChanged,
  });

  final TextEditingController controller;
  final String label;
  final ValueChanged<double?> onChanged;

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: controller,
      keyboardType: const TextInputType.numberWithOptions(decimal: true),
      onChanged: (String value) => onChanged(MoneyFormatter.tryParse(value)),
      decoration: InputDecoration(
        labelText: label,
        hintText: '0',
        prefixText: '${MoneyFormatter.currencySymbol} ',
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
      ),
    );
  }
}

class _DateField extends StatelessWidget {
  const _DateField({
    required this.label,
    required this.value,
    required this.onPick,
    required this.onClear,
  });

  final String label;
  final DateTime? value;
  final VoidCallback onPick;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final DateTime? date = value;
    return LabeledField(
      label: label,
      optionalText: l10n.catalogProductFormOptional,
      child: Row(
        children: <Widget>[
          Expanded(
            child: OutlinedButton.icon(
              onPressed: onPick,
              icon: const Icon(Icons.event_outlined),
              label: Text(
                date == null
                    ? l10n.purchaseFormPickDate
                    : DateFormatter.longDate(date),
              ),
            ),
          ),
          if (date != null)
            IconButton(
              tooltip: l10n.purchaseFormClearDate,
              onPressed: onClear,
              icon: const Icon(Icons.close_rounded),
            ),
        ],
      ),
    );
  }
}

class _LineCard extends StatefulWidget {
  const _LineCard({
    required this.line,
    required this.lineTotal,
    required this.onQuantity,
    required this.onUnitCost,
    required this.onDiscount,
    required this.onRemove,
    super.key,
  });

  final PurchaseDraftLine line;
  final double lineTotal;
  final ValueChanged<int> onQuantity;
  final ValueChanged<double?> onUnitCost;
  final ValueChanged<double?> onDiscount;
  final VoidCallback onRemove;

  @override
  State<_LineCard> createState() => _LineCardState();
}

class _LineCardState extends State<_LineCard> {
  late final TextEditingController _cost = TextEditingController(
    text: MoneyFormatter.amountOnly(widget.line.unitCost),
  );
  late final TextEditingController _discount = TextEditingController(
    text: widget.line.discountAmount > 0
        ? MoneyFormatter.amountOnly(widget.line.discountAmount)
        : '',
  );

  @override
  void dispose() {
    _cost.dispose();
    _discount.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final PurchaseDraftLine line = widget.line;

    return AppCard(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.md,
        AppSpacing.sm,
        AppSpacing.lg,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      line.productName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTextStyles.bodyStrong,
                    ),
                    Text(
                      <String>[
                        ?line.variantLabel,
                        MoneyFormatter.format(widget.lineTotal),
                      ].join(' · '),
                      style: AppTextStyles.captionSmall,
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: l10n.inventoryRemoveLine,
                onPressed: widget.onRemove,
                icon: const Icon(Icons.close_rounded, size: 20),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Row(
            children: <Widget>[
              QuantityStepper(
                quantity: line.quantity,
                buttonSize: 38,
                onIncrement: () => widget.onQuantity(line.quantity + 1),
                onDecrement: () => widget.onQuantity(line.quantity - 1),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.only(right: AppSpacing.sm),
                  child: _MoneyField(
                    controller: _cost,
                    label: l10n.inventoryUnitCostLabel,
                    onChanged: widget.onUnitCost,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Padding(
            padding: const EdgeInsets.only(right: AppSpacing.sm),
            child: _MoneyField(
              controller: _discount,
              label: l10n.purchaseFormLineDiscountLabel,
              onChanged: widget.onDiscount,
            ),
          ),
        ],
      ),
    );
  }
}
