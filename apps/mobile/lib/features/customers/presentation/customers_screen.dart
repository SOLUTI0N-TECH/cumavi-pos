import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_radius.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/money_formatter.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/app_search_field.dart';
import '../../../core/widgets/brand_mark.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/load_more_listener.dart';
import '../../../core/widgets/screen_header.dart';
import '../../../core/widgets/status_pill.dart';
import '../domain/customers.dart';
import 'customers_cubit.dart';

/// "Clientes": the business's customers by name, searchable, with what
/// each one bought.
class CustomersScreen extends StatefulWidget {
  const CustomersScreen({
    required this.onBack,
    required this.onOpenCustomer,
    this.onAddCustomer,
    super.key,
  });

  final VoidCallback onBack;

  /// Opens a customer's card; the list reloads when it comes back.
  final Future<void> Function(Customer customer) onOpenCustomer;

  /// "Nuevo cliente"; `null` without `customer.manage`.
  final Future<void> Function()? onAddCustomer;

  @override
  State<CustomersScreen> createState() => _CustomersScreenState();
}

class _CustomersScreenState extends State<CustomersScreen> {
  @override
  void initState() {
    super.initState();
    context.read<CustomersCubit>().load();
  }

  Future<void> _then(Future<void> navigation) async {
    await navigation;
    if (mounted) await context.read<CustomersCubit>().load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final Future<void> Function()? onAdd = widget.onAddCustomer;

    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<CustomersCubit, CustomersState>(
          builder: (BuildContext context, CustomersState state) {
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
                    title: l10n.customersTitle,
                    subtitle: state.status == CustomersStatus.ready
                        ? l10n.customersSubtitle(state.total)
                        : null,
                    onBack: widget.onBack,
                    trailing: onAdd == null
                        ? null
                        : IconButton.filledTonal(
                            tooltip: l10n.customersAdd,
                            onPressed: () => _then(onAdd()),
                            icon: const Icon(Icons.person_add_alt_1_rounded),
                          ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    0,
                    AppSpacing.pageHorizontal,
                    AppSpacing.md,
                  ),
                  child: AppSearchField(
                    hintText: l10n.customersSearchHint,
                    onChanged: context.read<CustomersCubit>().search,
                  ),
                ),
                Expanded(
                  child: CustomerList(
                    state: state,
                    onTap: (Customer customer) =>
                        _then(widget.onOpenCustomer(customer)),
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

/// The list of [state], with its empty, failed and loading looks. Shared
/// by "Clientes" and the checkout's picker.
class CustomerList extends StatelessWidget {
  const CustomerList({
    required this.state,
    required this.onTap,
    this.padding = const EdgeInsets.fromLTRB(
      AppSpacing.pageHorizontal,
      0,
      AppSpacing.pageHorizontal,
      AppSpacing.xxl,
    ),
    super.key,
  });

  final CustomersState state;
  final ValueChanged<Customer> onTap;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return switch (state.status) {
      CustomersStatus.loading => const Center(
        child: CircularProgressIndicator(),
      ),
      CustomersStatus.failure => Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: EmptyStateView(
          icon: Icons.cloud_off_rounded,
          title: l10n.customersLoadFailed,
          message: state.failure?.localizedMessage(l10n) ?? '',
        ),
      ),
      CustomersStatus.ready when state.customers.isEmpty => Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: state.query.trim().isEmpty
            ? EmptyStateView(
                icon: Icons.people_outline_rounded,
                title: l10n.customersEmptyTitle,
                message: l10n.customersEmptyMessage,
              )
            : EmptyStateView(
                icon: Icons.search_off_rounded,
                title: l10n.customersNoResultsTitle,
                message: l10n.customersNoResultsMessage(state.query.trim()),
              ),
      ),
      CustomersStatus.ready => LoadMoreListener(
        hasMore: state.hasMore,
        onLoadMore: context.read<CustomersCubit>().loadMore,
        child: ListView.separated(
          padding: padding,
          itemCount: state.customers.length + (state.isLoadingMore ? 1 : 0),
          separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
          itemBuilder: (BuildContext context, int index) {
            if (index == state.customers.length) {
              return const Padding(
                padding: EdgeInsets.all(AppSpacing.md),
                child: Center(child: CircularProgressIndicator()),
              );
            }
            final Customer customer = state.customers[index];
            return CustomerTile(
              customer: customer,
              onTap: () => onTap(customer),
            );
          },
        ),
      ),
    };
  }
}

/// A customer in a list: initials, name, contact and what they bought.
class CustomerTile extends StatelessWidget {
  const CustomerTile({required this.customer, required this.onTap, super.key});

  final Customer customer;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final String contact = <String>[
      ?customer.phone,
      if (customer.docNumber case final String doc)
        customerDocLabel(l10n, customer.docType, doc),
    ].join(' · ');
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: <Widget>[
              BusinessAvatar(
                initials: customer.initials,
                size: 44,
                fontSize: 16,
                borderRadius: 22,
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      customer.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTextStyles.bodyStrong,
                    ),
                    if (contact.isNotEmpty)
                      Text(
                        contact,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTextStyles.captionSmall,
                      ),
                    Text(
                      l10n.customersPurchases(customer.totals.purchases),
                      style: AppTextStyles.captionSmall,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: <Widget>[
                  if (customer.totals.spent > 0)
                    Text(
                      MoneyFormatter.format(customer.totals.spent),
                      style: AppTextStyles.bodyStrong,
                    ),
                  if (customer.source == CustomerSource.onlineOrder)
                    StatusPill(
                      label: l10n.customersSourceOnline,
                      background: AppColors.infoSurface,
                      foreground: AppColors.infoText,
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// `CI 6543210`, `NIT 1023456029`.
String customerDocLabel(
  AppLocalizations l10n,
  CustomerDocType? type,
  String number,
) =>
    '${type == CustomerDocType.nit ? l10n.receiptNitLabel : l10n.receiptCiLabel} $number';

/// The checkout's "Cliente": search one, or create it on the spot.
abstract final class CustomerPickerSheet {
  /// The customer picked, or `null` if the sheet was closed.
  static Future<Customer?> show(
    BuildContext context, {
    required CustomersCubit Function() createCubit,
    Future<Customer?> Function(BuildContext context)? onCreate,
  }) {
    final AppLocalizations l10n = context.l10n;
    return AppBottomSheet.show<Customer>(
      context: context,
      title: l10n.customerPickerTitle,
      builder: (BuildContext sheetContext) => BlocProvider<CustomersCubit>(
        create: (_) => createCubit()..load(),
        child: SizedBox(
          height: MediaQuery.sizeOf(sheetContext).height * 0.6,
          child: _PickerBody(onCreate: onCreate),
        ),
      ),
    );
  }
}

class _PickerBody extends StatelessWidget {
  const _PickerBody({this.onCreate});

  /// Opens "Nuevo cliente" over the sheet (with the sheet's context).
  final Future<Customer?> Function(BuildContext context)? onCreate;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final Future<Customer?> Function(BuildContext context)? create = onCreate;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        AppSearchField(
          hintText: l10n.customersSearchHint,
          onChanged: context.read<CustomersCubit>().search,
        ),
        if (create != null)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: () async {
                final Customer? created = await create(context);
                if (created != null && context.mounted) {
                  Navigator.of(context).pop(created);
                }
              },
              icon: const Icon(Icons.person_add_alt_1_rounded),
              label: Text(l10n.customersAdd),
            ),
          ),
        const SizedBox(height: AppSpacing.sm),
        Expanded(
          child: BlocBuilder<CustomersCubit, CustomersState>(
            builder: (BuildContext context, CustomersState state) =>
                CustomerList(
                  state: state,
                  padding: EdgeInsets.zero,
                  onTap: (Customer customer) =>
                      Navigator.of(context).pop(customer),
                ),
          ),
        ),
      ],
    );
  }
}
