import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/money_formatter.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/labeled_field.dart';
import '../../../../core/widgets/primary_button.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../../../core/widgets/selectable_tile.dart';
import '../../../../core/widgets/tinted_banner.dart';
import '../../../cash_register/presentation/widgets/quick_amount_selector.dart';
import '../../domain/entities/cart.dart';
import '../../domain/entities/sale.dart';
import '../cubit/checkout_cubit.dart';
import '../cubit/checkout_state.dart';
import '../view_data/payment_method_view_data.dart';

/// Payment screen: total, one or several payments, cash received and
/// change.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({
    required this.onBack,
    required this.onCompleted,
    this.onCartChanged,
    this.onPickCustomer,
    super.key,
  });

  final VoidCallback onBack;

  /// The store changed some prices: the sale screen's cart takes them.
  final ValueChanged<Cart>? onCartChanged;

  /// Called with the registered sale so the caller can show the receipt.
  final void Function(Sale sale) onCompleted;

  /// Searches or creates the customer of a counter sale; `null` hides the
  /// option (an online order, or no `customer.view`).
  final Future<SaleCustomer?> Function()? onPickCustomer;

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final TextEditingController _receivedController = TextEditingController();

  @override
  void initState() {
    super.initState();
    context.read<CheckoutCubit>().load();
  }

  @override
  void dispose() {
    _receivedController.dispose();
    super.dispose();
  }

  void _selectQuickAmount(double amount) {
    _receivedController.text = MoneyFormatter.amountOnly(amount);
    context.read<CheckoutCubit>().amountReceivedChanged(amount);
  }

  List<double> _quickAmounts(double total) {
    final double rounded = (total / 50).ceil() * 50;
    return <double>[
      if (rounded > total) rounded,
      rounded + 50,
      rounded + 150,
    ].take(3).toList();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;

    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<CheckoutCubit, CheckoutState>(
          listener: (BuildContext context, CheckoutState state) {
            if (state.updatedPrices > 0) widget.onCartChanged?.call(state.cart);
            if (state.status == CheckoutStatus.completed &&
                state.sale != null) {
              widget.onCompleted(state.sale!);
            }
            if (state.status == CheckoutStatus.failure &&
                state.failure != null) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text(state.failure!.localizedMessage(l10n))),
              );
            }
          },
          builder: (BuildContext context, CheckoutState state) {
            final CheckoutCubit cubit = context.read<CheckoutCubit>();

            return Column(
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    AppSpacing.xl,
                    AppSpacing.pageHorizontal,
                    0,
                  ),
                  child: PushedScreenHeader(
                    title: l10n.salesCheckoutTitle,
                    subtitle: l10n.salesCheckoutSubtitle(
                      l10n.itemCount(state.cart.itemCount),
                    ),
                    onBack: widget.onBack,
                  ),
                ),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.pageHorizontal,
                      AppSpacing.lg,
                      AppSpacing.pageHorizontal,
                      AppSpacing.xxl,
                    ),
                    children: <Widget>[
                      if (state.updatedPrices > 0) ...<Widget>[
                        TintedBanner(
                          icon: Icons.sell_outlined,
                          title: l10n.salesCheckoutPricesUpdated(
                            state.updatedPrices,
                          ),
                          background: AppColors.warningSurface,
                          foreground: AppColors.warningText,
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],
                      _TotalCard(
                        total: state.total,
                        onSeeDetail: widget.onBack,
                      ),
                      if (widget.onPickCustomer case final pick?
                          when state.allowCustomer) ...<Widget>[
                        const SizedBox(height: AppSpacing.md),
                        _CustomerTile(
                          customer: state.customer,
                          onPick: () async {
                            final SaleCustomer? customer = await pick();
                            if (customer != null) {
                              cubit.customerSelected(customer);
                            }
                          },
                          onClear: () => cubit.customerSelected(null),
                        ),
                      ],
                      const SizedBox(height: AppSpacing.xxl),
                      if (state.isSplit)
                        ..._splitPayments(context, state, cubit)
                      else
                        ..._singlePayment(context, state, cubit),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    0,
                    AppSpacing.pageHorizontal,
                    AppSpacing.xxl,
                  ),
                  child: PrimaryButton(
                    label: l10n.salesCheckoutConfirmButton,
                    icon: Icons.check_rounded,
                    isLoading: state.status == CheckoutStatus.submitting,
                    onPressed: state.canConfirm ? cubit.confirm : null,
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }

  /// One payment for everything: the method, and the cash handed over.
  List<Widget> _singlePayment(
    BuildContext context,
    CheckoutState state,
    CheckoutCubit cubit,
  ) {
    final AppLocalizations l10n = context.l10n;
    final PaymentEntry payment = state.payments.single;
    return <Widget>[
      Text(
        l10n.salesCheckoutPaymentMethodLabel,
        style: AppTextStyles.bodyStrong.copyWith(color: AppColors.inkSoft),
      ),
      const SizedBox(height: AppSpacing.md),
      GridView.count(
        crossAxisCount: 2,
        mainAxisSpacing: AppSpacing.sm + 2,
        crossAxisSpacing: AppSpacing.sm + 2,
        childAspectRatio: 2.5,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        children: state.methods
            .map(
              (PaymentMethod method) => SelectableTile(
                label: method.localizedName(l10n),
                icon: method.icon,
                iconColor: method.tintColor,
                iconBackground: method.tintSurface,
                isSelected: state.paymentMethod.id == method.id,
                onTap: () => cubit.paymentMethodSelected(method),
              ),
            )
            .toList(),
      ),
      if (payment.method.requiresReference) ...<Widget>[
        const SizedBox(height: AppSpacing.lg),
        _ReferenceField(
          key: ValueKey<String>('reference-${payment.key}'),
          initial: payment.reference,
          onChanged: (String value) => cubit.referenceChanged(0, value),
        ),
      ],
      if (state.isCashPayment) ...<Widget>[
        const SizedBox(height: AppSpacing.xxl),
        LabeledField(
          label: l10n.salesCheckoutAmountReceivedLabel,
          child: AmountInputField(
            controller: _receivedController,
            onChanged: (String value) =>
                cubit.amountReceivedChanged(MoneyFormatter.tryParse(value)),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        QuickAmountSelector(
          amounts: _quickAmounts(state.total),
          selectedAmount: state.amountReceived,
          onAmountSelected: _selectQuickAmount,
          leadingLabel: l10n.salesCheckoutExactAmount,
          onLeadingSelected: () => _selectQuickAmount(state.total),
        ),
        const SizedBox(height: AppSpacing.lg),
        TintedBanner(
          title: l10n.salesCheckoutChangeTitle,
          subtitle:
              '${MoneyFormatter.format(state.effectiveAmountReceived)} '
              '− ${MoneyFormatter.format(state.total)}',
          background: AppColors.successSurface,
          foreground: AppColors.successTextStrong,
          trailingText: MoneyFormatter.format(state.change),
          trailingStyle: AppTextStyles.amountMd.copyWith(
            fontSize: 28,
            color: AppColors.successTextStrong,
          ),
        ),
      ],
      if (state.canAddPayment) ...<Widget>[
        const SizedBox(height: AppSpacing.lg),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: cubit.addPayment,
            icon: const Icon(Icons.add_rounded),
            label: Text(l10n.salesCheckoutAddPayment),
          ),
        ),
      ],
    ];
  }

  /// Several payments: a card each, and what is still to cover.
  List<Widget> _splitPayments(
    BuildContext context,
    CheckoutState state,
    CheckoutCubit cubit,
  ) {
    final AppLocalizations l10n = context.l10n;
    final double remaining = state.remaining;
    return <Widget>[
      Text(
        l10n.salesCheckoutPaymentsTitle,
        style: AppTextStyles.bodyStrong.copyWith(color: AppColors.inkSoft),
      ),
      const SizedBox(height: AppSpacing.md),
      for (int i = 0; i < state.payments.length; i++)
        Padding(
          key: ValueKey<int>(state.payments[i].key),
          padding: const EdgeInsets.only(bottom: AppSpacing.md),
          child: _PaymentCard(
            payment: state.payments[i],
            methods: state.methods,
            onMethod: (PaymentMethod m) => cubit.methodChanged(i, m),
            onAmount: (double a) => cubit.amountChanged(i, a),
            onTendered: (double? t) => cubit.tenderedChanged(i, t),
            onReference: (String r) => cubit.referenceChanged(i, r),
            onRemove: () => cubit.removePayment(i),
          ),
        ),
      if (state.canAddPayment)
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: cubit.addPayment,
            icon: const Icon(Icons.add_rounded),
            label: Text(l10n.salesCheckoutAddPayment),
          ),
        ),
      const SizedBox(height: AppSpacing.sm),
      if (remaining.abs() < 0.005)
        TintedBanner(
          icon: Icons.check_circle_outline_rounded,
          title: l10n.salesCheckoutPaymentsBalanced,
          background: AppColors.successSurface,
          foreground: AppColors.successTextStrong,
          trailingText: state.change > 0
              ? l10n.salesCheckoutChangeShort(
                  MoneyFormatter.format(state.change),
                )
              : null,
        )
      else
        TintedBanner(
          icon: Icons.info_outline_rounded,
          title: remaining > 0
              ? l10n.salesCheckoutPaymentsMissing(
                  MoneyFormatter.format(remaining),
                )
              : l10n.salesCheckoutPaymentsOver(
                  MoneyFormatter.format(-remaining),
                ),
          background: AppColors.warningSurface,
          foreground: AppColors.warningText,
        ),
    ];
  }
}

/// One payment of a split: method, amount, and the cash handed over or the
/// reference the method asks for.
class _PaymentCard extends StatefulWidget {
  const _PaymentCard({
    required this.payment,
    required this.methods,
    required this.onMethod,
    required this.onAmount,
    required this.onTendered,
    required this.onReference,
    required this.onRemove,
  });

  final PaymentEntry payment;
  final List<PaymentMethod> methods;
  final ValueChanged<PaymentMethod> onMethod;
  final ValueChanged<double> onAmount;
  final ValueChanged<double?> onTendered;
  final ValueChanged<String> onReference;
  final VoidCallback onRemove;

  @override
  State<_PaymentCard> createState() => _PaymentCardState();
}

class _PaymentCardState extends State<_PaymentCard> {
  late final TextEditingController _amount = TextEditingController(
    text: MoneyFormatter.amountOnly(widget.payment.amount),
  );
  final FocusNode _amountFocus = FocusNode();

  @override
  void didUpdateWidget(covariant _PaymentCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    // The last payment follows what the others leave, unless being typed.
    final double? typed = MoneyFormatter.tryParse(_amount.text);
    if (!_amountFocus.hasFocus && typed != widget.payment.amount) {
      _amount.text = MoneyFormatter.amountOnly(widget.payment.amount);
    }
  }

  @override
  void dispose() {
    _amount.dispose();
    _amountFocus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final PaymentEntry payment = widget.payment;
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
                child: DropdownButtonFormField<String>(
                  initialValue: payment.method.id,
                  isExpanded: true,
                  decoration: const InputDecoration(isDense: true),
                  items: <DropdownMenuItem<String>>[
                    for (final PaymentMethod method in widget.methods)
                      DropdownMenuItem<String>(
                        value: method.id,
                        child: Row(
                          children: <Widget>[
                            Icon(
                              method.icon,
                              size: 18,
                              color: method.tintColor,
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Flexible(
                              child: Text(
                                method.name,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                  onChanged: (String? id) {
                    final PaymentMethod? method = widget.methods
                        .where((PaymentMethod m) => m.id == id)
                        .firstOrNull;
                    if (method != null) widget.onMethod(method);
                  },
                ),
              ),
              IconButton(
                tooltip: l10n.salesCheckoutRemovePayment,
                onPressed: widget.onRemove,
                icon: const Icon(Icons.close_rounded, size: 20),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          Padding(
            padding: const EdgeInsets.only(right: AppSpacing.sm),
            child: Row(
              children: <Widget>[
                Expanded(
                  child: TextField(
                    controller: _amount,
                    focusNode: _amountFocus,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    onChanged: (String value) =>
                        widget.onAmount(MoneyFormatter.tryParse(value) ?? 0),
                    decoration: InputDecoration(
                      labelText: l10n.salesCheckoutPaymentAmount,
                      prefixText: '${MoneyFormatter.currencySymbol} ',
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(AppRadius.md),
                      ),
                    ),
                  ),
                ),
                if (payment.method.isCash) ...<Widget>[
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: TextField(
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      onChanged: (String value) =>
                          widget.onTendered(MoneyFormatter.tryParse(value)),
                      decoration: InputDecoration(
                        labelText: l10n.salesCheckoutReceivedShort,
                        prefixText: '${MoneyFormatter.currencySymbol} ',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AppRadius.md),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (payment.method.requiresReference) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Padding(
              padding: const EdgeInsets.only(right: AppSpacing.sm),
              child: _ReferenceField(
                initial: payment.reference,
                onChanged: widget.onReference,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// The transfer or voucher number a method asks for.
class _ReferenceField extends StatelessWidget {
  const _ReferenceField({
    required this.initial,
    required this.onChanged,
    super.key,
  });

  final String initial;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return TextFormField(
      initialValue: initial,
      maxLength: 80,
      onChanged: onChanged,
      decoration: InputDecoration(
        labelText: l10n.salesCheckoutReference,
        hintText: l10n.salesCheckoutReferenceHint,
        counterText: '',
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
      ),
    );
  }
}

class _TotalCard extends StatelessWidget {
  const _TotalCard({required this.total, required this.onSeeDetail});

  final double total;
  final VoidCallback onSeeDetail;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
      decoration: BoxDecoration(
        color: AppColors.ink,
        borderRadius: BorderRadius.circular(AppRadius.xxl),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  l10n.salesCheckoutTotalLabel,
                  style: AppTextStyles.caption.copyWith(
                    color: AppColors.white.withValues(alpha: 0.72),
                  ),
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text.rich(
                  TextSpan(
                    text: '${MoneyFormatter.currencySymbol} ',
                    style: AppTextStyles.amountMd.copyWith(
                      fontSize: 22,
                      color: AppColors.white.withValues(alpha: 0.72),
                    ),
                    children: <InlineSpan>[
                      TextSpan(
                        text: MoneyFormatter.amountOnly(total),
                        style: AppTextStyles.amountXl.copyWith(
                          color: AppColors.white,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: TextButton(
              onPressed: onSeeDetail,
              style: TextButton.styleFrom(
                backgroundColor: AppColors.white.withValues(alpha: 0.12),
                foregroundColor: AppColors.white,
                padding: const EdgeInsets.symmetric(horizontal: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                ),
              ),
              child: Text(l10n.salesCheckoutSeeDetailButton),
            ),
          ),
        ],
      ),
    );
  }
}

/// "Cliente" of a counter sale: add one, or the one picked with its
/// document and a button to take it out.
class _CustomerTile extends StatelessWidget {
  const _CustomerTile({
    required this.customer,
    required this.onPick,
    required this.onClear,
  });

  final SaleCustomer? customer;
  final VoidCallback onPick;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final SaleCustomer? picked = customer;
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        onTap: onPick,
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.sm,
          ),
          child: Row(
            children: <Widget>[
              Icon(
                picked == null
                    ? Icons.person_add_alt_outlined
                    : Icons.person_rounded,
                color: AppColors.inkSoft,
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: picked == null
                    ? Text(
                        l10n.salesCheckoutCustomerAdd,
                        style: AppTextStyles.body,
                      )
                    : Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            l10n.salesCheckoutCustomerLabel,
                            style: AppTextStyles.captionSmall,
                          ),
                          Text(
                            picked.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTextStyles.bodyStrong,
                          ),
                          if (picked.docNumber case final String doc)
                            Text(
                              '${picked.isNit ? l10n.receiptNitLabel : l10n.receiptCiLabel} $doc',
                              style: AppTextStyles.captionSmall,
                            ),
                        ],
                      ),
              ),
              if (picked != null)
                IconButton(
                  tooltip: l10n.salesCheckoutCustomerRemove,
                  onPressed: onClear,
                  icon: const Icon(Icons.close_rounded),
                )
              else
                const Icon(Icons.chevron_right_rounded),
            ],
          ),
        ),
      ),
    );
  }
}
