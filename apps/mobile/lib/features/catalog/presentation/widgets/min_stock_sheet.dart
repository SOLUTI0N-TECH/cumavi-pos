import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_bottom_sheet.dart';
import '../../../../core/widgets/primary_button.dart';
import '../../../inventory/domain/stock_alerts.dart';
import '../../domain/entities/product.dart';
import '../../domain/entities/product_variant.dart';

/// "Stock mínimo" of a product in the active branch: one field for a simple
/// product, one per variant otherwise. An empty field goes back to the
/// business default ([threshold]). Returns only what changed (empty when
/// nothing did), or `null` when closed.
class MinStockSheet extends StatefulWidget {
  const MinStockSheet({
    required this.product,
    required this.threshold,
    super.key,
  });

  final Product product;
  final int threshold;

  static Future<List<MinStockChange>?> show(
    BuildContext context, {
    required Product product,
    required int threshold,
  }) => AppBottomSheet.show<List<MinStockChange>>(
    context: context,
    title: context.l10n.minStockSheetTitle,
    subtitle: product.name,
    builder: (_) => MinStockSheet(product: product, threshold: threshold),
  );

  @override
  State<MinStockSheet> createState() => _MinStockSheetState();
}

/// One editable minimum: the product itself ([variant] `null`) or a
/// variant.
final class _Row {
  _Row({required this.initial, required this.stock, this.variant})
    : controller = TextEditingController(text: initial?.toString() ?? '');

  final ProductVariant? variant;
  final int? initial;
  final int stock;
  final TextEditingController controller;

  int? get value => int.tryParse(controller.text.trim());
}

class _MinStockSheetState extends State<MinStockSheet> {
  late final List<_Row> _rows = widget.product.hasVariants
      ? <_Row>[
          for (final ProductVariant variant in widget.product.variants)
            _Row(
              variant: variant,
              initial: variant.minStock,
              stock: variant.stockQuantity,
            ),
        ]
      : <_Row>[
          _Row(
            initial: widget.product.minStock,
            stock: widget.product.stockQuantity,
          ),
        ];

  @override
  void dispose() {
    for (final _Row row in _rows) {
      row.controller.dispose();
    }
    super.dispose();
  }

  void _save() => Navigator.of(context).pop(<MinStockChange>[
    for (final _Row row in _rows)
      if (row.value != row.initial)
        MinStockChange(
          productId: widget.product.id,
          variantId: row.variant?.id,
          minStock: row.value,
        ),
  ]);

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            l10n.minStockSheetCaption(widget.threshold),
            style: AppTextStyles.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(context).height * 0.45,
            ),
            child: ListView(
              shrinkWrap: true,
              children: <Widget>[
                for (final _Row row in _rows)
                  Padding(
                    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                    child: Row(
                      children: <Widget>[
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                row.variant?.label ??
                                    l10n.minStockSheetFieldLabel,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: AppTextStyles.bodySmallStrong,
                              ),
                              Text(
                                l10n.catalogDetailStockUnits(row.stock),
                                style: AppTextStyles.captionSmall,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: AppSpacing.md),
                        SizedBox(
                          width: 96,
                          child: TextField(
                            controller: row.controller,
                            keyboardType: TextInputType.number,
                            inputFormatters: <TextInputFormatter>[
                              FilteringTextInputFormatter.digitsOnly,
                              LengthLimitingTextInputFormatter(6),
                            ],
                            textAlign: TextAlign.end,
                            decoration: InputDecoration(
                              isDense: true,
                              hintText: '${widget.threshold}',
                              hintStyle: AppTextStyles.body.copyWith(
                                color: AppColors.textPlaceholder,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          PrimaryButton(label: l10n.minStockSheetSave, onPressed: _save),
        ],
      ),
    );
  }
}
