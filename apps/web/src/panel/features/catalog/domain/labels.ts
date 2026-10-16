import { type Product, variantLabel } from './product';

/** One printable label: a simple product or one active variant. */
export interface LabelItem {
  /** `<productId>` or `<productId>:<variantId>`. */
  key: string;
  name: string;
  variant: string;
  /** Barcode first (what the scanner reads), then SKU; null cannot be printed. */
  code: string | null;
  price: number;
  stock: number;
}

/** PRO-R9 without branch prices: own variant price, else the product's. */
export function labelItems(product: Product): LabelItem[] {
  if (!product.hasVariants) {
    return [
      {
        key: product.id,
        name: product.name,
        variant: '',
        code: product.barcode ?? product.sku,
        price: product.salePrice,
        stock: product.stock,
      },
    ];
  }
  return product.variants
    .filter((variant) => variant.isActive)
    .map((variant) => ({
      key: `${product.id}:${variant.id}`,
      name: product.name,
      variant: variantLabel(product.options, variant.optionValues),
      code: variant.barcode ?? variant.sku,
      price: variant.price ?? product.salePrice,
      stock: variant.stock,
    }));
}

/** Quantities typed in the labels page → the labels to print, in order. */
export function expandLabels(items: readonly LabelItem[], quantities: Record<string, number>): LabelItem[] {
  return items.flatMap((item) =>
    item.code ? Array.from({ length: Math.max(0, Math.min(500, quantities[item.key] ?? 0)) }, () => item) : [],
  );
}
