# Inventario

## 0. Ficha

| | |
|---|---|
| Fase backend | B3 (stock, movimientos, transferencias), B10 (conteos, alertas) |
| Features móviles | F3 (hecha, se conecta), F16, F24 |
| Depende de | [productos](productos.md), [sucursales](sucursales.md) |
| Estado | Hecho en backend (2026-10-14) y en la app (F3 conectada, F24, 2026-10-16); stock mínimo, alertas y conteos en B10 |

## 1. Objetivo

Saber cuántas unidades hay de cada variante en cada sucursal, y que **todo
cambio de stock tenga un registro** con motivo, persona y documento de origen.

## 2. Alcance v1

- Stock por sucursal y variante (`branch_stock`).
- Libro de movimientos inmutable (`stock_movements`).
- Ingreso de mercadería sin orden de compra (varias líneas, costo opcional,
  proveedor o nota), como F3.
- Ajustes: agregar, quitar o contar (la app calcula la diferencia), con motivo.
- Historial con filtros (producto, variante, tipo, fechas, sucursal).
- Ver el stock de otras sucursales (con permiso).
- **Transferencias entre sucursales** en dos pasos (enviar y recibir).
- Stock mínimo por variante y sucursal (B10).

## 3. Fuera de alcance

- Conteos de inventario con documento (`inventory_counts`) → B10.
- Lotes, vencimientos y números de serie → posterior (veterinarias y
  farmacias lo pedirán).
- Reserva de stock para pedidos → posterior.
- Stock negativo permitido → no previsto.

## 4. Reglas de negocio

- **INV-R1** El stock nunca baja de 0 (`insufficientStock`, con
  `details: [{variantId, available, requested}]`).
- **INV-R2** El único camino para cambiar stock es `StockService.apply`; todo
  cambio crea un movimiento con `stock_after`.
- **INV-R3** Un lote de movimientos se aplica completo o no se aplica.
- **INV-R4** Tipos: `initial`, `purchase`, `adjustment`, `sale`,
  `cancellation`, `return`, `transfer_out`, `transfer_in`. Los ajustes exigen
  motivo: `count`, `damage`, `loss`, `other`, `variant_removed`
  (`adjustmentReasonRequired`).
- **INV-R5** Un ajuste con diferencia 0 se rechaza (`noStockChange`); cantidades
  enteras > 0 (`invalidStockQuantity`); ingreso vacío → `emptyGoodsReceipt`.
- **INV-R6** El ingreso sin orden de compra puede actualizar el costo de la
  variante si se indica `unitCost` (según `cost_update_mode`, con
  `CostService`, el mismo de las compras). Puede llevar un proveedor del
  negocio (`supplierId`, activo: `supplierInactive`); el lote guarda su nombre
  en `supplier_name`.
- **INV-R7** Transferencia: al **enviar** sale el stock del origen
  (`transfer_out`); al **recibir** entra en el destino lo recibido
  (`transfer_in`). La diferencia entre enviado y recibido no genera otro
  movimiento: queda en la línea (`quantity_sent` − `quantity_received`) como
  faltante en tránsito, visible en el detalle y en reportes. Origen ≠ destino
  (`transferSameBranch`).
- **INV-R8** Se puede cancelar una transferencia solo en borrador; una enviada
  se recibe (aunque sea con 0).
- **INV-R9** El nombre del producto y el label de la variante se copian en el
  movimiento (el historial no cambia si se renombra).
- **INV-R10** Stock mínimo (`branch_stock.min_stock`), por variante y
  sucursal; un producto simple usa su variante por defecto. Si es `null` rige
  el umbral del negocio (`low_stock_threshold`, "mínimo por defecto").
  - Un producto pasa a "Stock bajo" con `cantidad <= umbral` o si una variante
    con mínimo propio está en su mínimo o por debajo.
  - **Solo un mínimo propio genera aviso**: cuando un movimiento baja el stock
    de más del mínimo a su mínimo o menos (`antes > min` y `después <= min`).
    Mientras siga por debajo no se repite; si sube por encima del mínimo y
    vuelve a bajar, avisa otra vez. El umbral del negocio solo cuenta para
    las listas.
  - Aviso `stock.low` (bandeja y push) a quienes tienen `stock.adjust` y
    acceso a la sucursal, sin excluir a quien hizo la venta: en una tienda de
    una persona, esa persona tiene que enterarse. Un aviso por operación,
    con todas sus variantes.
  - "Reponer stock" (`GET /stock/reorder`) lista lo que está en su mínimo o
    por debajo, agrupado por el último proveedor al que se le compró:
    - `incoming`: lo pendiente de las órdenes de compra `confirmed` y
      `partiallyReceived` de la sucursal.
    - Cantidad sugerida = `max(1, 2·mínimo − stock − incoming)`: repone hasta
      el doble del mínimo; la app deja cambiarla.
    - Primero lo agotado; luego lo más lejos de su mínimo. Hasta 500 ítems.
    - El último costo solo sale con `product.view_cost`.

Propuestas para B10 (el panel simulado ya las sigue, N10):

- **INV-R10** Un conteo (CI-0001, numerado por negocio) congela al empezar el
  stock de la sucursal de cada variante de su alcance (una categoría o todo el
  catálogo activo).
- **INV-R11** Un solo conteo en curso por sucursal (`countInProgress`).
- **INV-R12** Al aplicar (`stock.count_apply`), cada línea contada con
  diferencia (contado − congelado) crea un ajuste con motivo `count` y
  `source` = el conteo, sumado al stock de ese momento: lo vendido mientras se
  contaba no se pierde. Todo o nada; si una línea dejaría stock negativo →
  `insufficientStock`. Sin nada contado → `nothingCounted`.
- **INV-R13** Las líneas sin contar no cambian. Un conteo aplicado o
  cancelado ya no se edita (`invalidCountTransition`).
- **INV-R14** Stock mínimo por variante y sucursal (`PATCH /v1/stock/{variantId}/min`,
  entero ≥ 0 o `null`, `invalidMinStock`); si existe, reemplaza al umbral del
  negocio para el nivel de stock. Sugerencia de reposición: llegar al doble
  del mínimo.

## 5. Estados de transferencia

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> sent : enviar (sale stock del origen)
  draft --> cancelled
  sent --> received : recibir (entra stock al destino)
```

## 6. Tablas

`branch_stock`, `stock_movements`, `stock_batches`, `stock_transfers`,
`stock_transfer_lines` (B10: `inventory_counts`, `inventory_count_lines`). Ver
[modelo de datos](../modelo-de-datos.md) §4.

## 7. Endpoints

| Método | Ruta | Permiso | Idempotente | Descripción |
|---|---|---|---|---|
| POST | `/v1/stock-movements` | `stock.receive` o `stock.adjust` | sí | Lote: `{id, kind: receipt \| adjustment, supplierId?, supplierName?, note?, lines: [{productId, variantId?, quantity \| delta \| countedQuantity, reason?, unitCost?, note?}]}`; el `id` del lote evita duplicados |
| GET | `/v1/stock-movements?productId&variantId&types&from&to&cursor&limit` | `stock.movements_view` | — | Historial de la sucursal: `{items, nextCursor}` |
| GET | `/v1/stock?variantIds=` | `stock.view_all_branches` | — | Stock por sucursal de esas variantes |
| POST | `/v1/stock-transfers` | `stock.transfer_send` | sí | Crear borrador `{toBranchId, lines, note}` |
| POST | `/v1/stock-transfers/{id}/send` | `stock.transfer_send` | sí | Enviar |
| POST | `/v1/stock-transfers/{id}/receive` | `stock.transfer_receive` (en destino) | sí | `{lines: [{variantId, quantityReceived}]}` |
| POST | `/v1/stock-transfers/{id}/cancel` | `stock.transfer_send` | — | |
| GET | `/v1/stock-transfers?status&direction=in\|out` | `stock.movements_view` | — | |
| PATCH | `/v1/stock/min` | `stock.adjust` | — | `{items: [{productId, variantId?, minStock: int ≥ 0 \| null}]}`, de 1 a 200; devuelve `[{productId, variantId, quantity, minStock}]`. Audita `stock.min_changed` (INV-R10) |
| GET | `/v1/stock/reorder?categoryId&supplierId` | `stock.adjust` o `purchase.create` | — | `{threshold, count, groups: [{supplier \| null, items: [{productId, variantId, productName, variantLabel, sku, quantity, minStock, minSource: variant \| business, incoming, suggestedQuantity, lastUnitCost?, lastPurchasedAt}]}]}` (INV-R10) |
| GET/POST | `/v1/inventory-counts` | `stock.count` | sí (POST) | Conteos de la sucursal; crear `{categoryId?, note?}` (B10, propuesto por el panel) |
| PUT | `/v1/inventory-counts/{id}/lines` | `stock.count` | — | `{lines: [{lineId, counted \| null}]}` (propuesto) |
| POST | `/v1/inventory-counts/{id}/apply` | `stock.count_apply` | sí | INV-R12 (propuesto) |
| POST | `/v1/inventory-counts/{id}/cancel` | `stock.count` | — | (propuesto) |

Las ventas, devoluciones y compras **no** usan estos endpoints: generan sus
movimientos internamente.

## 8. Errores

`insufficientStock`, `noStockChange`, `invalidStockQuantity`,
`adjustmentReasonRequired`, `emptyGoodsReceipt` (contrato de F3);
`transferSameBranch`, `invalidTransferTransition` (409); `variantNotFound`
(404).

## 9. Permisos

`stock.receive`, `stock.adjust`, `stock.movements_view`,
`stock.view_all_branches`, `stock.transfer_send`, `stock.transfer_receive`.

## 10. Eventos

`stock.low` (`DOMAIN_EVENTS.stockLow`), después del commit, cuando una
operación cruza el mínimo propio de una o más variantes (INV-R10):
`{businessId, branchId, branchName, items: [{variantId, productId,
productName, variantLabel, quantity, minStock}]}`. La notificación lleva
`data: {branchId, variantId?}` y en la app abre "Reponer stock".
Transferencia enviada → notificación a la sucursal destino.

## 11. Concurrencia, idempotencia y auditoría

- `UPDATE … SET quantity = quantity + delta WHERE quantity + delta >= 0`, con
  líneas ordenadas por `variant_id` (ver
  [arquitectura](../arquitectura-backend.md) §8).
- Cada línea lleva un id del cliente: reintentar no duplica movimientos.
- Los ajustes (`stock.adjust`) se auditan.

## 12. Impacto en la app POS

- F3 se conecta: `InventoryRepository.recordMovements` → `POST /stock-movements`.
- F24: el stock mostrado es el de la sucursal activa; el detalle del producto
  muestra "Otras sucursales"; nuevas pantallas de transferencias (enviar,
  recibir, lista).
- `StockMovement.userName` viene del servidor.
- B10: el detalle del producto muestra "Mínimo" (propio, por defecto o
  cuántas variantes tienen el suyo) y lo edita con `stock.adjust`. "Reponer
  stock" (`/inventory/reorder`) se abre desde el Inicio, el Inventario,
  Compras y el aviso `stock.low`; cada grupo crea una orden de compra
  prellenada o se envía al proveedor por WhatsApp.

## 13. Impacto en la web

El stock mostrado es el de la sucursal elegida para el pedido (ver
[ecommerce](ecommerce.md)).

## 14. Origen en LaCase

- `src/product/products_branches/services/products-branches.service.ts`:
  `applyStockDelta` y `adjustStock` (UPDATE atómico) → `StockService`.
- `src/inventory/adjustments/*` → referencia para `inventory_counts` (B10).
- No se copia `pos-stock.service.ts` (descuento diferido al cerrar sesión): en
  Cumavi el stock se descuenta en el momento.

## 15. Criterios de aceptación

- Dadas 2 unidades, cuando dos ventas simultáneas piden 2 cada una, entonces
  una se completa y la otra responde `insufficientStock`; el stock queda en 0,
  nunca en −2.
- Cuando se aplica un lote de 3 líneas y la tercera no tiene stock, entonces
  ninguna línea se aplica.
- Una transferencia de 10 enviada y recibida con 9 deja: −10 en el origen, +9
  en el destino, y la transferencia muestra un faltante de 1.
- El mismo lote enviado dos veces con el mismo `Idempotency-Key` crea los
  movimientos una sola vez.
- Con mínimo 5 y stock 6, una venta de 2 avisa al dueño y al encargado (no
  al cajero); otra venta de 1 no vuelve a avisar; una devolución que sube el
  stock por encima de 5 y otra venta que lo baja avisan de nuevo.
- Sin mínimo propio no hay aviso, aunque el producto quede bajo el umbral.

## 16. Preguntas abiertas

- ¿Recibir una transferencia con faltante exige motivo? Propuesta: nota
  opcional.
