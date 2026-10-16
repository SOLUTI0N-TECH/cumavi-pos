import 'package:equatable/equatable.dart';

/// One photo of a product's gallery. Variants point at it by [id].
final class ProductImage extends Equatable {
  const ProductImage({required this.id, required this.path, this.fileId});

  final String id;

  /// Bundled asset in the demo, a file after capturing it, or the URL of
  /// an uploaded photo.
  final String path;

  /// The uploaded file (server photos); `null` while the photo is only on
  /// the phone and still has to be uploaded.
  final String? fileId;

  bool get isUploaded => fileId != null;

  @override
  List<Object?> get props => <Object?>[id, path, fileId];
}
