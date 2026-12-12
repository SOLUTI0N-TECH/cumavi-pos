import 'package:equatable/equatable.dart';

/// One opening range of a weekday: `Lunes 09:00–13:00`. A day can have
/// several ranges (`branch_opening_hours`).
final class OpeningHoursRange extends Equatable {
  const OpeningHoursRange({
    required this.weekday,
    required this.opensAt,
    required this.closesAt,
  });

  /// ISO weekday: 1 = Monday … 7 = Sunday, like [DateTime.weekday].
  final int weekday;

  /// Minutes since midnight.
  final int opensAt;
  final int closesAt;

  bool contains(int minuteOfDay) =>
      minuteOfDay >= opensAt && minuteOfDay < closesAt;

  bool overlaps(OpeningHoursRange other) =>
      weekday == other.weekday &&
      opensAt < other.closesAt &&
      other.opensAt < closesAt;

  @override
  List<Object?> get props => <Object?>[weekday, opensAt, closesAt];
}

/// A branch as the store sees it (`branches.sells_online`, its pickup and
/// delivery flags and its opening hours).
final class StoreBranch extends Equatable {
  const StoreBranch({
    required this.id,
    required this.name,
    this.code = '',
    this.sellsOnline = false,
    this.pickupEnabled = false,
    this.deliveryEnabled = false,
    this.openingHours = const <OpeningHoursRange>[],
  });

  final String id;
  final String name;
  final String code;

  /// Its stock and hours are on the web.
  final bool sellsOnline;
  final bool pickupEnabled;

  /// It can send the store's deliveries.
  final bool deliveryEnabled;
  final List<OpeningHoursRange> openingHours;

  /// Ranges of [weekday], earliest first.
  List<OpeningHoursRange> rangesFor(int weekday) =>
      openingHours
          .where((OpeningHoursRange range) => range.weekday == weekday)
          .toList()
        ..sort(
          (OpeningHoursRange a, OpeningHoursRange b) =>
              a.opensAt.compareTo(b.opensAt),
        );

  /// Without hours the branch is closed for web orders (`SUC-R5`).
  bool isOpenAt(DateTime moment) {
    final int minute = moment.hour * 60 + moment.minute;
    return rangesFor(moment.weekday)
        .any((OpeningHoursRange range) => range.contains(minute));
  }

  StoreBranch copyWith({
    bool? sellsOnline,
    bool? pickupEnabled,
    bool? deliveryEnabled,
    List<OpeningHoursRange>? openingHours,
  }) => StoreBranch(
    id: id,
    name: name,
    code: code,
    sellsOnline: sellsOnline ?? this.sellsOnline,
    pickupEnabled: pickupEnabled ?? this.pickupEnabled,
    deliveryEnabled: deliveryEnabled ?? this.deliveryEnabled,
    openingHours: openingHours ?? this.openingHours,
  );

  @override
  List<Object?> get props => <Object?>[
    id,
    name,
    code,
    sellsOnline,
    pickupEnabled,
    deliveryEnabled,
    openingHours,
  ];
}

/// How the store sells online (`online_stores`), with the branches that
/// sell online and the one that sends the deliveries.
final class StoreSettings extends Equatable {
  const StoreSettings({
    required this.isEnabled,
    required this.slug,
    this.tagline = '',
    this.whatsapp = '',
    this.deliveryNote = '',
    this.deliveryBranchId,
    this.acceptOutsideHours = true,
    this.showOutOfStock = false,
    this.branches = const <StoreBranch>[],
  });

  /// The web answers only while it is on (`ECO-R1`).
  final bool isEnabled;

  /// The store's part of the link: `illimani-store`.
  final String slug;
  final String tagline;

  /// National mobile number that receives the orders' messages.
  final String whatsapp;

  /// Shown on the web when the customer picks delivery.
  final String deliveryNote;

  /// The branch that sends the deliveries; none = pickup only.
  final String? deliveryBranchId;

  /// Orders placed while closed are taken; the web says when it opens.
  final bool acceptOutsideHours;
  final bool showOutOfStock;

  /// Every active branch of the business, the default one first.
  final List<StoreBranch> branches;

  StoreBranch? branchById(String id) =>
      branches.where((StoreBranch b) => b.id == id).firstOrNull;

  /// The branch that delivers, when it sells online and delivers.
  StoreBranch? get deliveryBranch => switch (deliveryBranchId) {
    final String id => switch (branchById(id)) {
      final StoreBranch b when b.sellsOnline && b.deliveryEnabled => b,
      _ => null,
    },
    null => null,
  };

  /// Branches that can be picked to deliver.
  List<StoreBranch> get deliveryCandidates => <StoreBranch>[
    for (final StoreBranch b in branches)
      if (b.sellsOnline && b.deliveryEnabled) b,
  ];

  /// A customer can get an order: picking it up or with the delivery
  /// branch, like the backend checks before enabling the store.
  bool get canFulfill =>
      branches.any((StoreBranch b) => b.sellsOnline && b.pickupEnabled) ||
      deliveryBranch != null;

  /// Some branch that sells online is open at [moment].
  bool isOpenAt(DateTime moment) =>
      branches.any((StoreBranch b) => b.sellsOnline && b.isOpenAt(moment));

  /// [branch] in place of the one with its id.
  StoreSettings withBranch(StoreBranch branch) => copyWith(
    branches: <StoreBranch>[
      for (final StoreBranch b in branches) b.id == branch.id ? branch : b,
    ],
  );

  StoreSettings copyWith({
    bool? isEnabled,
    String? tagline,
    String? whatsapp,
    String? deliveryNote,
    String? deliveryBranchId,
    bool clearDeliveryBranch = false,
    bool? acceptOutsideHours,
    bool? showOutOfStock,
    List<StoreBranch>? branches,
  }) => StoreSettings(
    isEnabled: isEnabled ?? this.isEnabled,
    slug: slug,
    tagline: tagline ?? this.tagline,
    whatsapp: whatsapp ?? this.whatsapp,
    deliveryNote: deliveryNote ?? this.deliveryNote,
    deliveryBranchId: clearDeliveryBranch
        ? null
        : deliveryBranchId ?? this.deliveryBranchId,
    acceptOutsideHours: acceptOutsideHours ?? this.acceptOutsideHours,
    showOutOfStock: showOutOfStock ?? this.showOutOfStock,
    branches: branches ?? this.branches,
  );

  @override
  List<Object?> get props => <Object?>[
    isEnabled,
    slug,
    tagline,
    whatsapp,
    deliveryNote,
    deliveryBranchId,
    acceptOutsideHours,
    showOutOfStock,
    branches,
  ];
}
