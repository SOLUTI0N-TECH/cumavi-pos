import 'package:cumavi_pos_mobile/features/quick_switch/data/device_lock_store.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/presentation/device_lock.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/presentation/inactivity_lock.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  Future<DeviceLock> pumpLock(
    WidgetTester tester, {
    required int minutes,
    bool canLock = true,
  }) async {
    final DeviceLock lock = DeviceLock(InMemoryDeviceLockStore());
    await lock.setAutoLock(minutes);
    await tester.pumpWidget(
      InactivityLock(
        lock: lock,
        canLock: () => canLock,
        child: const Directionality(
          textDirection: TextDirection.ltr,
          child: SizedBox.expand(),
        ),
      ),
    );
    return lock;
  }

  testWidgets('locks after the idle minutes; a touch starts over', (
    WidgetTester tester,
  ) async {
    final DeviceLock lock = await pumpLock(tester, minutes: 2);

    await tester.pump(const Duration(seconds: 90));
    await tester.tap(find.byType(SizedBox), warnIfMissed: false);
    await tester.pump(const Duration(seconds: 90));
    expect(lock.isLocked, isFalse);

    await tester.pump(const Duration(seconds: 31));
    expect(lock.isLocked, isTrue);
  });

  testWidgets('never without the setting or without a PIN to come back', (
    WidgetTester tester,
  ) async {
    final DeviceLock never = await pumpLock(tester, minutes: 0);
    await tester.pump(const Duration(hours: 1));
    expect(never.isLocked, isFalse);

    final DeviceLock noPin = await pumpLock(tester, minutes: 2, canLock: false);
    await tester.pump(const Duration(minutes: 5));
    expect(noPin.isLocked, isFalse);
  });
}
