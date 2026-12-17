import type { ApiClient, Page } from '@cumavi-pos/api-client';

import { stockLevelQuery, type ApiProduct } from '@/panel/features/catalog/data/http-catalog-repository';
import type { StockLevel } from '@/panel/features/catalog/domain/product';
import type {
  AdjustmentReason,
  InventoryRepository,
  MovementBatch,
  MovementPage,
  MovementQuery,
  MovementType,
  StockMovement,
  StockQuery,
  StockRow,
  StockTransfer,
  TransferInput,
  TransferQuery,
  TransferStatus,
} from '../domain/stock';

// The backend hides the default variant of a simple product: its stock rows,
// movements and transfer lines come with `variantId: null`. The panel keys
// every row by variant, so a simple product uses its product id as the
// variant id, and the calls back to the backend leave `variantId` out.

type ApiMovementType = 'initial' | 'purchase' | 'adjustment' | 'sale' | 'cancellation' | 'saleReturn' | 'transferOut' | 'transferIn';

const TYPE_FROM_API: Record<ApiMovementType, MovementType> = {
  initial: 'initial',
  purchase: 'purchase',
  adjustment: 'adjustment',
  sale: 'sale',
  cancellation: 'cancellation',
  saleReturn: 'return',
  transferOut: 'transfer_out',
  transferIn: 'transfer_in',
};
const TYPE_TO_API = Object.fromEntries(Object.entries(TYPE_FROM_API).map(([api, panel]) => [panel, api])) as Record<
  MovementType,
  ApiMovementType
>;

interface ApiMovement {
  id: string;
  productId: string;
  productName: string;
  variantId: string | null;
  variantLabel: string | null;
  delta: number;
  stockAfter: number;
  type: ApiMovementType;
  reason: AdjustmentReason | null;
  note: string | null;
  unitCost: number | null;
  sourceId: string | null;
  userName: string;
  createdAt: string;
}

interface ApiTransfer {
  id: string;
  displayNumber: string;
  status: TransferStatus;
  fromBranch: { id: string; name: string };
  toBranch: { id: string; name: string };
  note: string | null;
  lines: {
    productId: string;
    variantId: string | null;
    productName: string;
    variantLabel: string | null;
    quantitySent: number;
    quantityReceived: number | null;
  }[];
  createdAt: string;
  sentAt: string | null;
  receivedAt: string | null;
}

/** `variantId` for the backend: left out for a simple product. */
const variantRef = (productId: string, variantId: string) => (variantId === productId ? {} : { variantId });

export function movementFromApi(movement: ApiMovement): StockMovement {
  return {
    id: movement.id,
    type: TYPE_FROM_API[movement.type] ?? 'adjustment',
    productId: movement.productId,
    productName: movement.productName,
    variantId: movement.variantId ?? movement.productId,
    variantLabel: movement.variantLabel ?? '',
    delta: movement.delta,
    stockAfter: movement.stockAfter,
    reason: movement.reason,
    note: movement.note,
    unitCost: movement.unitCost,
    sourceId: movement.sourceId,
    sourceNumber: null,
    userName: movement.userName,
    createdAt: movement.createdAt,
  };
}

export function transferFromApi(transfer: ApiTransfer): StockTransfer {
  return {
    id: transfer.id,
    number: transfer.displayNumber,
    status: transfer.status,
    fromBranchId: transfer.fromBranch.id,
    toBranchId: transfer.toBranch.id,
    note: transfer.note,
    lines: transfer.lines.map((line) => ({
      variantId: line.variantId ?? line.productId,
      productId: line.productId,
      productName: line.productName,
      variantLabel: line.variantLabel ?? '',
      sku: null,
      quantitySent: line.quantitySent,
      quantityReceived: line.quantityReceived,
    })),
    // The backend does not say who created or received a transfer yet.
    createdBy: '',
    createdAt: transfer.createdAt,
    sentAt: transfer.sentAt,
    receivedAt: transfer.receivedAt,
    receivedBy: null,
  };
}

/** Same rule as the backend: out at 0, low at the business threshold or the variant's own minimum. */
export function variantLevel(stock: number, minStock: number | null, threshold: number): StockLevel {
  if (stock <= 0) return 'out';
  return stock <= threshold || (minStock !== null && stock <= minStock) ? 'low' : 'ok';
}

/** The stock rows of a product: one per variant, or one for a simple product. */
export function stockRowsOf(product: ApiProduct & { minStock?: number | null }, threshold: number): StockRow[] {
  const cover = product.images[0];
  const imageUrl = (imageId: string | null) => {
    const image = (imageId && product.images.find((candidate) => candidate.id === imageId)) || cover;
    return image ? (image.thumbUrl ?? image.url) : null;
  };
  const base = { productId: product.id, productName: product.name, categoryId: product.categoryId };
  if (product.variants.length === 0) {
    const minStock = product.minStock ?? null;
    return [
      {
        ...base,
        variantId: product.id,
        variantLabel: '',
        sku: product.sku,
        barcode: product.barcode,
        imageUrl: imageUrl(null),
        ...(product.costPrice !== undefined && { unitCost: product.costPrice }),
        stock: product.stock,
        minStock,
        stockLevel: variantLevel(product.stock, minStock, threshold),
      },
    ];
  }
  return product.variants.map((variant) => {
    const minStock = (variant as { minStock?: number | null }).minStock ?? null;
    return {
      ...base,
      variantId: variant.id,
      variantLabel: (variant as { label?: string }).label ?? Object.values(variant.optionValues).join(' · '),
      sku: variant.sku,
      barcode: variant.barcode,
      imageUrl: imageUrl(variant.imageId),
      ...(variant.costPrice !== undefined && { unitCost: variant.costPrice }),
      stock: variant.stock,
      minStock,
      stockLevel: variantLevel(variant.stock, minStock, threshold),
    };
  });
}

/** `/v1/stock*`, `/v1/stock-movements` and `/v1/stock-transfers` (B3), with the active branch. */
export class HttpInventoryRepository implements InventoryRepository {
  private threshold: Promise<number> | null = null;

  constructor(private readonly api: ApiClient) {}

  async listStock({ q, categoryId, stockLevel, allBranches, needsRestock, variantIds, page, limit }: StockQuery): Promise<Page<StockRow>> {
    const levels = needsRestock ? 'low,outOfStock' : stockLevelQuery(stockLevel);
    const threshold = await this.lowStockThreshold();
    let rows: StockRow[];
    let total: number;
    if (variantIds) {
      // There is no lookup by variant: walk the catalog and keep the asked ones.
      const wanted = new Set(variantIds);
      rows = [];
      for (let current = 1; ; current += 1) {
        const result = await this.api.get<Page<ApiProduct>>('/products', { query: { page: current, limit: 100 } });
        rows.push(...result.items.flatMap((product) => stockRowsOf(product, threshold)).filter((row) => wanted.has(row.variantId)));
        if (current * result.limit >= result.total || rows.length >= wanted.size) break;
      }
      total = rows.length;
    } else {
      // Pages count products, not variant rows.
      const result = await this.api.get<Page<ApiProduct>>('/products', { query: { q, categoryId, stockLevel: levels, page, limit } });
      rows = result.items.flatMap((product) => stockRowsOf(product, threshold));
      if (stockLevel || needsRestock) rows = rows.filter((row) => (stockLevel ? row.stockLevel === stockLevel : row.stockLevel !== 'ok'));
      total = result.total;
    }
    if (allBranches && rows.length > 0) await this.addStockByBranch(rows);
    return { items: rows, total, page, limit };
  }

  async recordMovements(batch: MovementBatch, idempotencyKey: string): Promise<StockMovement[]> {
    const movements = await this.api.post<ApiMovement[]>(
      '/stock-movements',
      {
        id: idempotencyKey,
        kind: batch.kind,
        ...(batch.supplierId && { supplierId: batch.supplierId }),
        ...(batch.note && { note: batch.note }),
        lines: batch.lines.map((line) => ({
          productId: line.productId,
          ...variantRef(line.productId, line.variantId),
          // A receipt counts units in; an adjustment adds or removes them.
          ...(batch.kind === 'receipt' ? { quantity: line.delta } : line.countedQuantity !== undefined ? { countedQuantity: line.countedQuantity } : { delta: line.delta }),
          ...(line.reason && { reason: line.reason }),
          ...(line.unitCost !== undefined && { unitCost: line.unitCost }),
        })),
      },
      { idempotencyKey },
    );
    return movements.map(movementFromApi);
  }

  async listMovements({ productId, variantId, type, from, to, cursor, limit }: MovementQuery): Promise<MovementPage> {
    const simple = productId !== undefined && variantId === productId;
    const page = await this.api.get<{ items: ApiMovement[]; nextCursor: string | null }>('/stock-movements', {
      query: { productId, variantId: simple ? undefined : variantId, types: type && TYPE_TO_API[type], from, to, cursor, limit },
    });
    return { items: page.items.map(movementFromApi), nextCursor: page.nextCursor };
  }

  async listTransfers({ status, direction }: TransferQuery): Promise<StockTransfer[]> {
    return (await this.api.get<ApiTransfer[]>('/stock-transfers', { query: { status, direction } })).map(transferFromApi);
  }

  async getTransfer(id: string): Promise<StockTransfer> {
    return transferFromApi(await this.api.get<ApiTransfer>(`/stock-transfers/${encodeURIComponent(id)}`));
  }

  async createTransfer(input: TransferInput, idempotencyKey: string): Promise<StockTransfer> {
    const transfer = await this.api.post<ApiTransfer>(
      '/stock-transfers',
      {
        id: idempotencyKey,
        toBranchId: input.toBranchId,
        ...(input.note && { note: input.note }),
        lines: input.lines.map((line) => ({ productId: line.productId, ...variantRef(line.productId, line.variantId), quantity: line.quantity })),
      },
      { idempotencyKey },
    );
    return transferFromApi(transfer);
  }

  async sendTransfer(id: string): Promise<StockTransfer> {
    return transferFromApi(await this.api.post<ApiTransfer>(`/stock-transfers/${encodeURIComponent(id)}/send`));
  }

  async receiveTransfer(id: string, lines: { variantId: string; quantityReceived: number }[]): Promise<StockTransfer> {
    // Lines left out are received in full: a simple product (no variant id
    // on the backend) can only be received complete for now.
    const transfer = await this.getTransfer(id);
    const simple = new Set(transfer.lines.filter((line) => line.variantId === line.productId).map((line) => line.variantId));
    const body = { lines: lines.filter((line) => !simple.has(line.variantId)) };
    return transferFromApi(await this.api.post<ApiTransfer>(`/stock-transfers/${encodeURIComponent(id)}/receive`, body));
  }

  async cancelTransfer(id: string): Promise<StockTransfer> {
    return transferFromApi(await this.api.post<ApiTransfer>(`/stock-transfers/${encodeURIComponent(id)}/cancel`));
  }

  async setMinStock({ productId, variantId }: Pick<StockRow, 'productId' | 'variantId'>, minStock: number | null): Promise<void> {
    await this.api.patch('/stock/min', { items: [{ productId, ...variantRef(productId, variantId), minStock }] });
  }

  private lowStockThreshold(): Promise<number> {
    this.threshold ??= this.api
      .get<{ lowStockThreshold: number }>('/business/settings')
      .then((settings) => settings.lowStockThreshold)
      .catch(() => {
        this.threshold = null;
        return 5;
      });
    return this.threshold;
  }

  /** Stock in every branch: by variant from `/stock`, by product for simple ones. */
  private async addStockByBranch(rows: StockRow[]): Promise<void> {
    const variantRows = rows.filter((row) => row.variantId !== row.productId);
    const simpleRows = rows.filter((row) => row.variantId === row.productId);
    const toRecord = (branches: { branchId: string; stock: number }[]) =>
      Object.fromEntries(branches.map((branch) => [branch.branchId, branch.stock]));
    const [byVariant, bySimple] = await Promise.all([
      variantRows.length
        ? this.api.get<{ variantId: string; branches: { branchId: string; stock: number }[] }[]>('/stock', {
            query: { variantIds: variantRows.map((row) => row.variantId).join(',') },
          })
        : Promise.resolve([]),
      Promise.all(
        simpleRows.map((row) =>
          this.api.get<{ stockByBranch?: { branchId: string; stock: number }[] }>(`/products/${encodeURIComponent(row.productId)}`),
        ),
      ),
    ]);
    const variantStock = new Map(byVariant.map((entry) => [entry.variantId, toRecord(entry.branches)]));
    for (const row of variantRows) row.stockByBranch = variantStock.get(row.variantId) ?? {};
    simpleRows.forEach((row, index) => {
      row.stockByBranch = toRecord(bySimple[index]?.stockByBranch ?? []);
    });
  }
}
