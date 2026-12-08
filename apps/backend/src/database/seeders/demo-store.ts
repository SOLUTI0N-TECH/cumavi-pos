import { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ProductsService } from '../../catalog/products/products.service';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import { OrdersService } from '../../orders/orders.service';
import { PublicOrdersService } from '../../orders/public-orders.service';
import { PaymentMethodsService } from '../../payments/payment-methods.service';
import { OnlineStoreService } from '../../store/online-store.service';

/**
 * Tienda en línea de demo: habilitada, Sopocachi despacha los envíos, y tres
 * pedidos web en C1 (nuevo, confirmado con envío y listo para cobrar).
 */
export async function seedDemoStore(
  app: INestApplicationContext,
  ownerCtx: TenantContext,
  main: string,
): Promise<{ slug: string; orders: number }> {
  const stores = app.get(OnlineStoreService);
  const publicOrders = app.get(PublicOrdersService);
  const orders = app.get(OrdersService);
  const products = app.get(ProductsService);
  const methods = app.get(PaymentMethodsService);
  const ctx: TenantContext = { ...ownerCtx, branchId: main };

  const store = await stores.update(ctx, {
    isEnabled: true,
    tagline: 'Ropa y calzado con estilo paceño',
    whatsapp: '76543210',
    deliveryBranchId: main,
    deliveryNote: 'Envíos en La Paz de lunes a sábado',
  });

  const { items } = await products.list(ctx, { page: 1, limit: 50 });
  const lines = items
    .map((product) => {
      if (!product.variants.length) {
        return product.stock >= 2 ? { productId: product.id } : null;
      }
      const variant = product.variants.find((v) => v.stock >= 2);
      return variant ? { productId: product.id, variantId: variant.id } : null;
    })
    .filter(
      (line): line is { productId: string; variantId?: string } => !!line,
    );
  if (lines.length < 3) return { slug: store.slug, orders: 0 };
  const qr = (await methods.list(ctx, false)).find((m) => m.type === 'qr')!;

  const customers = [
    { name: 'Lucía Mamani', phone: '71112233' },
    {
      name: 'Diego Choque',
      phone: '72223344',
      address: 'Calle 21 de Calacoto #120',
    },
    { name: 'Sofía Quispe', phone: '73334455' },
  ];
  const placed: string[] = [];
  for (const [i, customer] of customers.entries()) {
    const order = await publicOrders.place(
      store.slug,
      {
        id: randomUUID(),
        branchId: main,
        fulfillment: customer.address ? 'delivery' : 'pickup',
        customer,
        paymentMethodId: qr.id,
        lines: [{ ...lines[i], quantity: 1 }],
      },
      undefined,
    );
    placed.push(order.id);
  }
  await orders.changeStatus(ctx, placed[1], {
    to: 'confirmed',
    deliveryFee: 15,
  });
  await orders.changeStatus(ctx, placed[2], { to: 'confirmed' });
  await orders.changeStatus(ctx, placed[2], { to: 'ready' });
  return { slug: store.slug, orders: placed.length };
}
