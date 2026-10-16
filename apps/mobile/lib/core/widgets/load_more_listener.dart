import 'package:flutter/widgets.dart';

/// Asks for the next page when the user scrolls near the end of [child]
/// (a list or grid of paged results).
class LoadMoreListener extends StatelessWidget {
  const LoadMoreListener({
    required this.child,
    required this.hasMore,
    required this.onLoadMore,
    this.threshold = 400,
    super.key,
  });

  final Widget child;
  final bool hasMore;
  final VoidCallback onLoadMore;

  /// Pixels before the end at which the next page is requested.
  final double threshold;

  @override
  Widget build(BuildContext context) {
    return NotificationListener<ScrollNotification>(
      onNotification: (ScrollNotification notification) {
        if (hasMore &&
            notification.metrics.axis == Axis.vertical &&
            notification.metrics.extentAfter < threshold) {
          onLoadMore();
        }
        return false;
      },
      child: child,
    );
  }
}
