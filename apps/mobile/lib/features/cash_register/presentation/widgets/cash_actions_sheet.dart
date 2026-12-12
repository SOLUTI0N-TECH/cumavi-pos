import 'package:flutter/material.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/app_bottom_sheet.dart';
import '../../../../core/widgets/selectable_tile.dart';

/// What can be done with the open drawer from Ventas.
enum CashAction { open, movements, close, switchRegister }

/// The open drawer's menu; only the actions the user may do are listed.
abstract final class CashActionsSheet {
  static Future<CashAction?> show(
    BuildContext context, {
    required Set<CashAction> actions,
  }) {
    final AppLocalizations l10n = context.l10n;
    return AppBottomSheet.show<CashAction>(
      context: context,
      title: l10n.cashRegisterActionsTitle,
      builder: (BuildContext sheetContext) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          for (final CashAction action in CashAction.values)
            if (actions.contains(action))
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: SelectableTile(
                  label: switch (action) {
                    CashAction.open => l10n.cashRegisterActionOpen,
                    CashAction.movements => l10n.cashRegisterActionMovements,
                    CashAction.close => l10n.cashRegisterActionClose,
                    CashAction.switchRegister => l10n.cashRegisterActionSwitch,
                  },
                  supportingText: switch (action) {
                    CashAction.switchRegister =>
                      l10n.cashRegisterActionSwitchHint,
                    _ => null,
                  },
                  icon: switch (action) {
                    CashAction.open => Icons.lock_open_rounded,
                    CashAction.movements => Icons.swap_vert_rounded,
                    CashAction.close => Icons.lock_outline_rounded,
                    CashAction.switchRegister => Icons.swap_horiz_rounded,
                  },
                  isSelected: false,
                  onTap: () => Navigator.of(sheetContext).pop(action),
                ),
              ),
        ],
      ),
    );
  }
}
