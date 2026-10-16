import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../auth/domain/entities/session_info.dart';
import '../../../auth/presentation/cubit/session_cubit.dart';
import '../../../business_rules/presentation/business_rules_cubit.dart';
import '../../../cash_register/presentation/cubit/cash_register_cubit.dart';
import '../../../cash_register/presentation/cubit/cash_register_state.dart';
import '../../../cash_register/presentation/views/open_cash_session_view.dart';
import '../../../cash_register/presentation/widgets/cash_actions_sheet.dart';
import '../../../catalog/presentation/scanner/barcode_camera.dart';
import '../views/sale_view.dart';

/// Ventas tab. With the drawer closed it asks to open it; once open it shows
/// the cart, which is the whole point-of-sale screen.
class SalesTabScreen extends StatefulWidget {
  const SalesTabScreen({
    required this.onOpenCatalog,
    required this.onCheckout,
    required this.onCloseCashRegister,
    required this.onOpenCashMovements,
    this.onScan,
    super.key,
  });

  final void Function({String? categoryId}) onOpenCatalog;
  final VoidCallback onCheckout;
  final VoidCallback onCloseCashRegister;

  /// "Entradas y salidas" of the open drawer.
  final VoidCallback onOpenCashMovements;
  final ScanCode? onScan;

  @override
  State<SalesTabScreen> createState() => _SalesTabScreenState();
}

class _SalesTabScreenState extends State<SalesTabScreen> {
  @override
  void initState() {
    super.initState();
    context.read<CashRegisterCubit>().load();
  }

  /// Selling without a drawer, the seller chose to open one.
  bool _openingDrawer = false;

  Future<void> _manageCashRegister() async {
    final CashRegisterCubit cash = context.read<CashRegisterCubit>();
    final SessionInfo session = context.read<SessionCubit>().state;
    final bool open = cash.state.isOpen;
    final CashAction? action = await CashActionsSheet.show(
      context,
      actions: <CashAction>{
        if (!open && session.can('cash.open')) CashAction.open,
        if (open && session.can('cash.movement')) CashAction.movements,
        if (open && session.can('cash.close')) CashAction.close,
        if (open && cash.state.canSwitchRegister) CashAction.switchRegister,
      },
    );
    switch (action) {
      case CashAction.open:
        setState(() => _openingDrawer = true);
      case CashAction.movements:
        widget.onOpenCashMovements();
      case CashAction.close:
        widget.onCloseCashRegister();
      case CashAction.switchRegister:
        await cash.changeRegister();
      case null:
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: BlocBuilder<CashRegisterCubit, CashRegisterState>(
        builder: (BuildContext context, CashRegisterState state) {
          if (state.status == CashRegisterStatus.initial ||
              (state.status == CashRegisterStatus.loading &&
                  state.session == null)) {
            return const Center(child: CircularProgressIndicator());
          }

          // The business may sell with no drawer open.
          final bool withoutDrawer =
              !state.isOpen &&
              !_openingDrawer &&
              context
                  .watch<BusinessRulesCubit>()
                  .state
                  .rules
                  .allowSaleWithoutSession;
          if (!state.isOpen && !withoutDrawer) {
            return const OpenCashSessionView();
          }
          if (state.isOpen) _openingDrawer = false;

          return SaleView(
            onOpenCatalog: widget.onOpenCatalog,
            onCheckout: widget.onCheckout,
            onManageCashRegister: _manageCashRegister,
            cashRegisterName: state.session?.cashRegisterName,
            sellingWithoutDrawer: withoutDrawer,
            onScan: widget.onScan,
          );
        },
      ),
    );
  }
}
