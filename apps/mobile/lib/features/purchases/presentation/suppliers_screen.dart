import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_radius.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/app_search_field.dart';
import '../../../core/widgets/brand_mark.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/load_more_listener.dart';
import '../../../core/widgets/screen_header.dart';
import '../../../core/widgets/status_pill.dart';
import '../domain/suppliers.dart';
import 'suppliers_cubit.dart';

/// "Proveedores": who the business buys from, searchable, with the
/// inactive ones at the end.
class SuppliersScreen extends StatefulWidget {
  const SuppliersScreen({
    required this.onBack,
    this.onOpenSupplier,
    this.onAddSupplier,
    super.key,
  });

  final VoidCallback onBack;

  /// Edits a supplier; `null` without `supplier.manage`. The list reloads
  /// when it comes back.
  final Future<void> Function(Supplier supplier)? onOpenSupplier;

  /// "Nuevo proveedor"; `null` without `supplier.manage`.
  final Future<void> Function()? onAddSupplier;

  @override
  State<SuppliersScreen> createState() => _SuppliersScreenState();
}

class _SuppliersScreenState extends State<SuppliersScreen> {
  @override
  void initState() {
    super.initState();
    context.read<SuppliersCubit>().load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<SuppliersCubit, SuppliersState>(
          builder: (BuildContext context, SuppliersState state) {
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
                    title: l10n.suppliersTitle,
                    subtitle: state.status == SuppliersStatus.ready
                        ? l10n.suppliersSubtitle(state.total)
                        : null,
                    onBack: widget.onBack,
                  ),
                ),
                Expanded(
                  child: SuppliersPane(
                    onOpenSupplier: widget.onOpenSupplier,
                    onAddSupplier: widget.onAddSupplier,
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

/// Search, "Nuevo proveedor" and the list: the body of "Proveedores".
class SuppliersPane extends StatelessWidget {
  const SuppliersPane({this.onOpenSupplier, this.onAddSupplier, super.key});

  final Future<void> Function(Supplier supplier)? onOpenSupplier;
  final Future<void> Function()? onAddSupplier;

  Future<void> _then(BuildContext context, Future<void> navigation) async {
    await navigation;
    if (context.mounted) await context.read<SuppliersCubit>().load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final Future<void> Function()? onAdd = onAddSupplier;
    final Future<void> Function(Supplier)? onOpen = onOpenSupplier;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.pageHorizontal,
            0,
            AppSpacing.pageHorizontal,
            AppSpacing.md,
          ),
          child: Row(
            children: <Widget>[
              Expanded(
                child: AppSearchField(
                  hintText: l10n.suppliersSearchHint,
                  onChanged: context.read<SuppliersCubit>().search,
                ),
              ),
              if (onAdd != null) ...<Widget>[
                const SizedBox(width: AppSpacing.sm),
                IconButton.filledTonal(
                  tooltip: l10n.suppliersAdd,
                  onPressed: () => _then(context, onAdd()),
                  icon: const Icon(Icons.add_business_rounded),
                ),
              ],
            ],
          ),
        ),
        Expanded(
          child: BlocBuilder<SuppliersCubit, SuppliersState>(
            builder: (BuildContext context, SuppliersState state) =>
                SupplierList(
                  state: state,
                  onTap: onOpen == null
                      ? null
                      : (Supplier supplier) => _then(context, onOpen(supplier)),
                ),
          ),
        ),
      ],
    );
  }
}

/// The list of [state], with its empty, failed and loading looks. Shared
/// by "Proveedores" and the picker.
class SupplierList extends StatelessWidget {
  const SupplierList({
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

  final SuppliersState state;
  final ValueChanged<Supplier>? onTap;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final ValueChanged<Supplier>? tap = onTap;
    return switch (state.status) {
      SuppliersStatus.loading => const Center(
        child: CircularProgressIndicator(),
      ),
      SuppliersStatus.failure => Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: EmptyStateView(
          icon: Icons.cloud_off_rounded,
          title: l10n.suppliersLoadFailed,
          message: state.failure?.localizedMessage(l10n) ?? '',
        ),
      ),
      SuppliersStatus.ready when state.suppliers.isEmpty => Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: state.query.trim().isEmpty
            ? EmptyStateView(
                icon: Icons.local_shipping_outlined,
                title: l10n.suppliersEmptyTitle,
                message: l10n.suppliersEmptyMessage,
              )
            : EmptyStateView(
                icon: Icons.search_off_rounded,
                title: l10n.suppliersNoResultsTitle,
                message: l10n.suppliersNoResultsMessage(state.query.trim()),
              ),
      ),
      SuppliersStatus.ready => LoadMoreListener(
        hasMore: state.hasMore,
        onLoadMore: context.read<SuppliersCubit>().loadMore,
        child: ListView.separated(
          padding: padding,
          itemCount: state.suppliers.length + (state.isLoadingMore ? 1 : 0),
          separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
          itemBuilder: (BuildContext context, int index) {
            if (index == state.suppliers.length) {
              return const Padding(
                padding: EdgeInsets.all(AppSpacing.md),
                child: Center(child: CircularProgressIndicator()),
              );
            }
            final Supplier supplier = state.suppliers[index];
            return SupplierTile(
              supplier: supplier,
              onTap: tap == null ? null : () => tap(supplier),
            );
          },
        ),
      ),
    };
  }
}

/// A supplier in a list: initials, name, contact and whether it is active.
class SupplierTile extends StatelessWidget {
  const SupplierTile({required this.supplier, this.onTap, super.key});

  final Supplier supplier;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final String contact = <String>[
      ?supplier.contactName,
      ?supplier.phone,
      if (supplier.nit case final String nit) '${l10n.receiptNitLabel} $nit',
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
                initials: supplier.initials,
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
                      supplier.name,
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
                  ],
                ),
              ),
              if (!supplier.isActive) ...<Widget>[
                const SizedBox(width: AppSpacing.sm),
                StatusPill(label: l10n.suppliersInactive),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// "Proveedor" of a purchase or a goods receipt: search one, or create it
/// on the spot.
abstract final class SupplierPickerSheet {
  /// The supplier picked, or `null` if the sheet was closed.
  static Future<Supplier?> show(
    BuildContext context, {
    required SuppliersCubit Function() createCubit,
    Future<Supplier?> Function(BuildContext context)? onCreate,
  }) {
    final AppLocalizations l10n = context.l10n;
    return AppBottomSheet.show<Supplier>(
      context: context,
      title: l10n.supplierPickerTitle,
      builder: (BuildContext sheetContext) => BlocProvider<SuppliersCubit>(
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

  /// Opens "Nuevo proveedor" over the sheet (with the sheet's context).
  final Future<Supplier?> Function(BuildContext context)? onCreate;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final Future<Supplier?> Function(BuildContext context)? create = onCreate;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        AppSearchField(
          hintText: l10n.suppliersSearchHint,
          onChanged: context.read<SuppliersCubit>().search,
        ),
        if (create != null)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: () async {
                final Supplier? created = await create(context);
                if (created != null && context.mounted) {
                  Navigator.of(context).pop(created);
                }
              },
              icon: const Icon(Icons.add_business_rounded),
              label: Text(l10n.suppliersAdd),
            ),
          ),
        const SizedBox(height: AppSpacing.sm),
        Expanded(
          child: BlocBuilder<SuppliersCubit, SuppliersState>(
            builder: (BuildContext context, SuppliersState state) =>
                SupplierList(
                  state: state,
                  padding: EdgeInsets.zero,
                  onTap: (Supplier supplier) =>
                      Navigator.of(context).pop(supplier),
                ),
          ),
        ),
      ],
    );
  }
}
