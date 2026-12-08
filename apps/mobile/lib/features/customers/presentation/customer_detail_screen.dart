import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/utils/money_formatter.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/key_value_row.dart';
import '../../../core/widgets/load_more_listener.dart';
import '../../../core/widgets/screen_header.dart';
import '../../sales/domain/entities/sale.dart';
import '../../sales/presentation/widgets/sale_row.dart';
import '../domain/customers.dart';
import 'customer_detail_cubit.dart';
import 'customers_screen.dart';

/// One customer: contact, totals and purchases; edit or delete them.
class CustomerDetailScreen extends StatefulWidget {
  const CustomerDetailScreen({
    required this.onBack,
    required this.onOpenSale,
    required this.onWhatsApp,
    required this.onCall,
    this.onEdit,
    this.canDelete = false,
    this.showSales = false,
    super.key,
  });

  final VoidCallback onBack;

  /// The receipt of one of their sales.
  final ValueChanged<Sale> onOpenSale;
  final ValueChanged<Customer> onWhatsApp;
  final ValueChanged<String> onCall;

  /// Opens the form with [Customer]; `null` without `customer.manage`.
  final Future<void> Function(Customer customer)? onEdit;
  final bool canDelete;

  /// Their purchases (needs `sale.view_all`).
  final bool showSales;

  @override
  State<CustomerDetailScreen> createState() => _CustomerDetailScreenState();
}

class _CustomerDetailScreenState extends State<CustomerDetailScreen> {
  @override
  void initState() {
    super.initState();
    context.read<CustomerDetailCubit>().load(withSales: widget.showSales);
  }

  Future<void> _delete(Customer customer) async {
    final AppLocalizations l10n = context.l10n;
    final CustomerDetailCubit cubit = context.read<CustomerDetailCubit>();
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (BuildContext dialogContext) => AlertDialog(
        title: Text(l10n.customerDelete),
        content: Text(l10n.customerDeleteConfirm(customer.name)),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(l10n.commonCancel),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            style: TextButton.styleFrom(foregroundColor: AppColors.errorText),
            child: Text(l10n.customerDelete),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final bool deleted = await cubit.delete();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          deleted
              ? l10n.customerDeleted(customer.name)
              : cubit.state.failure!.localizedMessage(l10n),
        ),
      ),
    );
    if (deleted) widget.onBack();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;

    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<CustomerDetailCubit, CustomerDetailState>(
          builder: (BuildContext context, CustomerDetailState state) {
            final Customer? customer = state.customer;
            final Future<void> Function(Customer customer)? onEdit =
                widget.onEdit;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    AppSpacing.xl,
                    AppSpacing.pageHorizontal,
                    AppSpacing.lg,
                  ),
                  child: PushedScreenHeader(
                    title: customer?.name ?? l10n.customersTitle,
                    subtitle: customer == null
                        ? null
                        : l10n.customerDetailSince(
                            DateFormatter.shortDate(customer.createdAt),
                          ),
                    onBack: widget.onBack,
                    trailing: customer != null && onEdit != null
                        ? IconButton.filledTonal(
                            tooltip: l10n.customerFormEditTitle,
                            onPressed: () => onEdit(customer),
                            icon: const Icon(Icons.edit_outlined),
                          )
                        : null,
                  ),
                ),
                if (state.isBusy) const LinearProgressIndicator(minHeight: 2),
                Expanded(
                  child: switch (state.status) {
                    CustomerDetailStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    CustomerDetailStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.cloud_off_rounded,
                        title: l10n.customersLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    CustomerDetailStatus.ready => _Details(
                      state: state,
                      customer: customer!,
                      showSales: widget.showSales,
                      onOpenSale: widget.onOpenSale,
                      onWhatsApp: widget.onWhatsApp,
                      onCall: widget.onCall,
                      onDelete: widget.canDelete && !state.isBusy
                          ? () => _delete(customer)
                          : null,
                    ),
                  },
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _Details extends StatelessWidget {
  const _Details({
    required this.state,
    required this.customer,
    required this.showSales,
    required this.onOpenSale,
    required this.onWhatsApp,
    required this.onCall,
    this.onDelete,
  });

  final CustomerDetailState state;
  final Customer customer;
  final bool showSales;
  final ValueChanged<Sale> onOpenSale;
  final ValueChanged<Customer> onWhatsApp;
  final ValueChanged<String> onCall;
  final VoidCallback? onDelete;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final CustomerTotals totals = customer.totals;
    final String? phone = customer.phone;
    final List<_Field> fields = <_Field>[
      if (phone != null) _Field(l10n.customerFormPhoneLabel, phone),
      if (customer.docNumber case final String doc)
        _Field(
          l10n.customerFormDocLabel,
          customerDocLabel(l10n, customer.docType, doc),
        ),
      if (customer.invoiceName case final String name)
        _Field(l10n.customerFormInvoiceNameLabel, name),
      if (customer.email case final String email)
        _Field(l10n.customerFormEmailLabel, email),
      if (customer.address case final String address)
        _Field(l10n.customerFormAddressLabel, address),
    ];

    return LoadMoreListener(
      hasMore: state.hasMoreSales,
      onLoadMore: context.read<CustomerDetailCubit>().loadMoreSales,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.pageHorizontal,
          0,
          AppSpacing.pageHorizontal,
          AppSpacing.xxl,
        ),
        children: <Widget>[
          AppCard(
            child: Row(
              children: <Widget>[
                _Stat(
                  label: l10n.customerDetailSpent,
                  value: MoneyFormatter.format(totals.spent),
                ),
                _Stat(
                  label: l10n.customerDetailPurchases,
                  value: '${totals.purchases}',
                ),
                _Stat(
                  label: l10n.customerDetailLastPurchase,
                  value: switch (totals.lastPurchaseAt) {
                    final DateTime last => DateFormatter.shortDate(last),
                    null => '—',
                  },
                ),
              ],
            ),
          ),
          if (phone != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Row(
              children: <Widget>[
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => onWhatsApp(customer),
                    icon: const Icon(Icons.chat_outlined),
                    label: Text(l10n.customerDetailWhatsApp),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => onCall(phone),
                    icon: const Icon(Icons.call_outlined),
                    label: Text(l10n.customerDetailCall),
                  ),
                ),
              ],
            ),
          ],
          if (fields.isNotEmpty || customer.note != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  for (final (int i, _Field field)
                      in fields.indexed) ...<Widget>[
                    if (i > 0) const SizedBox(height: AppSpacing.sm),
                    KeyValueRow(label: field.label, value: field.value),
                  ],
                  if (customer.note case final String note) ...<Widget>[
                    if (fields.isNotEmpty) const Divider(height: AppSpacing.xl),
                    Text(
                      l10n.customerFormNoteLabel,
                      style: AppTextStyles.captionSmall,
                    ),
                    Text(note, style: AppTextStyles.body),
                  ],
                ],
              ),
            ),
          ],
          if (showSales) ...<Widget>[
            const SizedBox(height: AppSpacing.xl),
            Text(l10n.customerDetailHistory, style: AppTextStyles.bodyStrong),
            const SizedBox(height: AppSpacing.sm),
            if (state.salesFailure case final failure?)
              Text(
                '${l10n.customerDetailHistoryFailed} '
                '${failure.localizedMessage(l10n)}',
                style: AppTextStyles.captionSmall,
              )
            else if (state.sales.isEmpty)
              Text(
                l10n.customerDetailHistoryEmpty,
                style: AppTextStyles.captionSmall,
              )
            else
              AppCard(
                padding: const EdgeInsets.all(AppSpacing.xs),
                child: Column(
                  children: <Widget>[
                    for (final Sale sale in state.sales)
                      SaleRow(
                        sale: sale,
                        showDate: true,
                        onTap: () => onOpenSale(sale),
                      ),
                  ],
                ),
              ),
          ],
          if (onDelete != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xl),
            TextButton.icon(
              onPressed: onDelete,
              style: TextButton.styleFrom(foregroundColor: AppColors.errorText),
              icon: const Icon(Icons.delete_outline_rounded),
              label: Text(l10n.customerDelete),
            ),
          ],
        ],
      ),
    );
  }
}

final class _Field {
  const _Field(this.label, this.value);

  final String label;
  final String value;
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(label, style: AppTextStyles.captionSmall),
          const SizedBox(height: 2),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppTextStyles.bodyStrong,
          ),
        ],
      ),
    );
  }
}
