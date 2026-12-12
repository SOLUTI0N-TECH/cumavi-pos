# Compras y proveedores

## 0. Ficha

| | |
|---|---|
| Fase backend | B9 |
| Features móviles | F25 (nueva) |
| Depende de | [productos](productos.md), [inventario](inventario.md), [caja](caja.md), [métodos de pago](metodos-de-pago.md) |
| Estado | Hecho (2026-12-09): proveedores, ingreso con proveedor, órdenes de compra, recepciones con costo, pagos (también desde caja) y cuentas por pagar |

## 1. Objetivo

Registrar lo que el negocio compra a sus proveedores: pedirlo (orden de
compra), recibirlo (aunque llegue en partes), pagarlo (al contado o a crédito) y
que el stock y el costo de los productos se actualicen solos.

## 2. Alcance v1

- Proveedores: nombre, NIT, contacto, celular, email, dirección, nota.
- **Orden de compra** (OC-0001) con sucursal destino, proveedor, líneas
  (variante, cantidad, costo unitario, descuento), descuento e impuesto
  globales, fechas esperada y de vencimiento.
- Estados: borrador → confirmada → parcialmente recibida → recibida, o
  cancelada.
- **Recepciones parciales**: cada recepción ingresa stock en la sucursal
  destino y actualiza el costo.
- **Pagos a proveedor**: varios abonos; estado de pago (sin pagar, parcial,
  pagado); "pagar desde caja" genera una salida de efectivo.
- Cuentas por pagar: OCs con saldo, por proveedor y vencimiento.
- Compartir la OC por WhatsApp al proveedor (texto armado en la app).

## 3. Fuera de alcance

- Devoluciones a proveedor → posterior.
- Facturas de proveedor y crédito fiscal → con facturación.
- Lista de reposición automática desde stock mínimo → B10 (F16).
- Compras en otra moneda → no previsto.

## 4. Reglas de negocio

- **COM-R1** Solo se editan órdenes en borrador. Al confirmar se congelan
  líneas y totales (`invalidPurchaseTransition`).
- **COM-R2** Total = Σ (cantidad × costo − descuento de línea) − descuento
  global + impuesto. Todo en centavos (`purchase-rules.ts`). El descuento
  global y el impuesto se reparten entre las líneas por mayor residuo
  (empates a la línea anterior); la parte de cada línea
  (`allocated_total`) ÷ cantidad, redondeada a centavos, es su **costo
  efectivo** (`unit_cost_effective`). Descuento de línea ≤ cantidad × costo y
  descuento global ≤ subtotal (`invalidDiscount`); impuesto ≥ 0.
- **COM-R3** Se recibe solo una OC confirmada o parcialmente recibida, en su
  sucursal destino: la sucursal activa (`x-branch-id`) debe ser la de la OC
  (`branchForbidden`) y el usuario necesita `purchase.receive` en ella. Por
  línea, recibido acumulado ≤ pedido (`receiveQuantityExceeded`, con
  `{orderLineId, pending}`). La sucursal destino se elige al crear la OC
  (`branchId`, obligatorio) y se mantiene al editarla si no se manda.
- **COM-R4** Cada línea recibida genera un movimiento `purchase` con
  `unit_cost` efectivo (costo de la línea con descuento e impuesto
  prorrateados), `source = purchase_receipt` y la nota "Compra OC-0001 ·
  Proveedor". `received_amount` suma lo recibido a costo efectivo (la línea
  completa suma su `allocated_total` exacto).
- **COM-R5 Costo** según `business_settings.cost_update_mode`:
  `last` → el costo de la variante pasa a ser el último costo;
  `average` → promedio ponderado con el stock total del negocio
  ((stock × costo actual + cantidad × costo nuevo) ÷ (stock + cantidad));
  `manual` → no cambia.
- **COM-R6** Cuando todo está recibido, la OC pasa a `received`. Si se cancela
  una OC parcialmente recibida, lo recibido se queda y lo pendiente se cierra
  (estado `received` con `closed_with_pending = true`, "cerrada con
  pendientes"); una OC sin recepciones (borrador o confirmada) pasa a
  `cancelled`. En ambos casos se guardan `cancelled_at`, `cancelled_by` y
  `cancel_reason`.
- **COM-R6b Monto adeudado**: el total no cambia después de confirmar; se debe
  `received_amount` si la OC se cerró con pendientes, nada si se canceló y el
  total en los demás casos. Cancelar o cerrar una OC cuyos pagos superan lo
  que quedaría adeudado responde `paymentExceedsDue` (devolver dinero al
  negocio queda fuera de alcance).
- **COM-R7** Pagos: Σ pagos ≤ monto adeudado (`paymentExceedsDue`, con
  `{balance}`); se pueden registrar desde la confirmación (anticipo) en OCs
  `confirmed`, `partially_received` o `received` (si no,
  `invalidPurchaseTransition`). Monto > 0; el método debe estar activo
  (`paymentMethodNotFound`) y, si pide referencia, traerla
  (`paymentReferenceRequired`). El pago guarda el nombre del método e
  `is_cash` como foto. `payment_status` (`unpaid`/`partial`/`paid`) se
  recalcula en cada pago.
- **COM-R8** Pagar "desde caja" (`fromCashSessionId`) exige un método
  `is_cash` (si no, `validationFailed`), el permiso `cash.movement` además de
  `purchase.pay`, y una sesión abierta de una sucursal a la que el usuario
  tiene acceso (la ruta es de negocio, no de sucursal: `cashSessionNotOpen`,
  `branchForbidden`). Bloquea la sesión (`FOR UPDATE`), exige efectivo
  suficiente (`insufficientCash`) y crea una salida `supplier_payment` con
  `source_type = 'purchase_payment'` y la descripción "Pago OC-0001 ·
  Proveedor" (CAJ-R9); el pago guarda `cash_movement_id`.
- **COM-R9** Proveedor con nombre único en el negocio, sin importar mayúsculas,
  tildes ni espacios (`supplierNameTaken`). No se borra: se desactiva con
  `PATCH {isActive: false}`. Uno inactivo no aparece en la lista (salvo
  `includeInactive=true`) ni se puede elegir en una OC nueva o en un ingreso
  (`supplierInactive`). Celular boliviano y correo opcionales
  (`invalidMobileNumber`, `validationFailed`).

## 5. Estados

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> confirmed : confirmar
  draft --> cancelled : cancelar
  confirmed --> partially_received : recibir parte
  confirmed --> received : recibir todo
  partially_received --> received : recibir el resto / cerrar con pendientes
  confirmed --> cancelled : cancelar (sin recepciones)
```

Estado de pago independiente: `unpaid → partial → paid`.

## 6. Tablas

`suppliers`, `purchase_orders`, `purchase_order_lines`, `purchase_receipts`,
`purchase_receipt_lines`, `purchase_payments`. Ver
[modelo de datos](../modelo-de-datos.md) §9.

## 7. Endpoints

| Método | Ruta | Permiso | Idempotente | Descripción |
|---|---|---|---|---|
| GET | `/v1/suppliers?q&includeInactive&page&limit` | `purchase.view` o `stock.receive` | — | Por nombre o NIT, activos primero; `stock.receive` para el selector del ingreso |
| POST | `/v1/suppliers` | `supplier.manage` | sí (`id` del cliente) | |
| GET | `/v1/suppliers/{id}` | `purchase.view` o `stock.receive` | — | |
| PATCH | `/v1/suppliers/{id}` | `supplier.manage` | — | También `isActive` |
| GET | `/v1/purchase-orders?status&paymentStatus&supplierId&branchId&from&to&cursor&limit` | `purchase.view` | — | Más nuevas primero, por cursor (`{items, nextCursor}`); `status` en CSV (`confirmed,partiallyReceived`); solo cabeceras |
| POST | `/v1/purchase-orders` | `purchase.create` | sí (`id` del cliente) | Borrador: `{id, supplierId, branchId, expectedDate?, dueDate?, discountAmount?, taxAmount?, note?, lines: [{productId, variantId?, quantity, unitCost, discountAmount?}]}` |
| PUT | `/v1/purchase-orders/{id}` | `purchase.create` | — | Reemplaza un borrador (mismos campos, sin `id`) |
| POST | `/v1/purchase-orders/{id}/confirm` | `purchase.confirm` | sí | |
| POST | `/v1/purchase-orders/{id}/receipts` | `purchase.receive` + sucursal destino activa | sí (`id` de la recepción) | `{id, lines: [{orderLineId, quantity}], note}` |
| POST | `/v1/purchase-orders/{id}/cancel` | `purchase.cancel` | sí | `{reason?}`; cancela o cierra con pendientes |
| POST | `/v1/purchase-orders/{id}/payments` | `purchase.pay` (+ `cash.movement` desde caja) | sí (`id` del pago) | `{id, paymentMethodId, amount, reference?, note?, fromCashSessionId?}`; devuelve la OC con sus pagos |
| GET | `/v1/purchase-orders/{id}` | `purchase.view` | — | Con líneas (pedido, recibido, pendiente, costo efectivo), recepciones y pagos |
| GET | `/v1/payables?supplierId&dueBefore` | `purchase.view` | — | OCs confirmadas, parcialmente recibidas o recibidas con saldo > 0, por vencimiento (sin fecha al final): `{total, overdue, suppliers: [{supplier, balance, overdue, orderCount}] (mayor saldo primero), orders: [cabecera + overdue]}`; vencida = fecha de pago anterior a hoy en la zona horaria del negocio; `dueBefore` = `YYYY-MM-DD` |

## 8. Errores

`supplierNotFound`, `purchaseOrderNotFound`, `paymentMethodNotFound` (404);
`supplierNameTaken`,
`supplierInactive`,
`invalidPurchaseTransition`, `receiveQuantityExceeded`, `paymentExceedsDue`,
`cashSessionNotOpen`, `insufficientCash` (409); `emptyGoodsReceipt`,
`invalidDiscount`, `negativeCostPrice`, `invalidStockQuantity`,
`paymentReferenceRequired`, `validationFailed` (422); `branchForbidden` (403,
recibir en otra sucursal o pagar desde la caja de una sucursal sin acceso),
`permissionDenied` (403, desde caja sin `cash.movement`). La app agrega
`purchaseSupplierRequired` (validación local, sin código del servidor).

## 9. Permisos

`supplier.manage`, `purchase.view`, `purchase.create`, `purchase.confirm`,
`purchase.receive`, `purchase.pay`, `purchase.cancel`.

## 10. Eventos

`purchase.received` → notificación "Llegó mercadería de OC-0001" (cuerpo:
proveedor, unidades y si quedó completa) a quienes tienen `purchase.view` en
la sucursal destino, menos quien recibió; `data: {purchaseOrderId}` abre el
detalle en la app.
Vencimientos próximos → recordatorio (B10).

Desde B10, "Reponer stock" ([inventario](inventario.md) INV-R10,
`GET /stock/reorder`) agrupa lo que está en su mínimo o por debajo por el
último proveedor de cada variante (la última OC confirmada, no borrador ni
cancelada) y resta lo que viene en camino (lo pendiente de las OCs
`confirmed` y `partiallyReceived` de la sucursal). El índice
`IDX_purchase_order_lines_variant` sostiene esa consulta.

## 11. Concurrencia, idempotencia y auditoría

- Recepción: `FOR UPDATE` en la OC; `quantity_received` con condición en el
  `UPDATE`; stock por `StockService`; costo en la misma transacción.
- Numeración `OC-0001` con `document_sequences` (LaCase usa `MAX()+1`).
- Auditoría: `supplier.created`, `supplier.updated`, `supplier.deactivated`,
  `purchase.confirmed`, `purchase.received`, `purchase.cancelled`,
  `purchase.closed` (cerrada con pendientes), `purchase.paid` (`{amount,
  method, cashSessionId}`).
- Pago idempotente por su `id`; `FOR UPDATE` en la OC, así dos pagos en
  paralelo no superan lo adeudado.
- Recepción idempotente por su `id`; dos recepciones en paralelo de la misma
  línea no superan lo pedido (el `UPDATE … WHERE quantity_received + q <=
  quantity_ordered` decide).
- Costo (`CostService`, compartido con el ingreso rápido): bloquea las
  variantes (`FOR UPDATE`, en orden) antes de leer costo y stock, así dos
  recepciones simultáneas de la misma variante no promedian con datos viejos.

## 12. Impacto en la app POS

F25 (nuevo): Más → Compras, con pestañas **Órdenes**, **Por pagar** y
**Proveedores**:

- Órdenes: chips Todas / Borradores / Por recibir / Recibidas / Canceladas,
  más nuevas primero y por páginas; "Nueva orden" con `purchase.create`.
- Formulario (nueva o borrador): proveedor (selector, obligatorio),
  productos buscados o escaneados con cantidad, costo (el actual por
  defecto) y descuento por línea; descuento e impuesto de la orden, entrega
  esperada, fecha de pago y nota; totales en vivo con el mismo prorrateo que
  el backend. "Guardar borrador" o "Guardar y confirmar" (`purchase.confirm`).
- Detalle: estado, destino, fechas, líneas (recibidas de pedidas, costo
  efectivo si difiere), totales, recibido y saldo, recepciones. Acciones
  según estado y permiso: Editar, Confirmar, Recibir mercadería (solo en la
  sucursal destino), Cancelar o Cerrar con pendientes (con motivo), y
  "Enviar al proveedor": el texto de la OC por WhatsApp si el proveedor tiene
  celular, por el menú de compartir si no.
- Recibir: por línea pendiente, cantidad que empieza en lo que falta y no lo
  supera; nota opcional.
- Pagos: en el detalle, estado de pago, lista de pagos (método, "desde
  caja", referencia, quién) y "Registrar pago" (`purchase.pay`, OC no
  borrador ni cancelada con saldo). La hoja elige el método activo, el monto
  (el saldo por defecto) y la referencia; "Pagar desde caja" solo aparece con
  un método de efectivo, la caja de este celular abierta y `cash.movement`.
  Después de pagar desde caja se refrescan la caja y el inicio.
- Por pagar: total y vencido, saldo por proveedor y OCs con saldo (las
  vencidas en rojo, por fecha de pago); tocar una abre su detalle.
- Actividad: grupo de filtro **Compras** (`purchase.*`, `supplier.*`).
- El "Ingreso de mercadería" de F3 se mantiene para compras rápidas sin OC;
  su campo "proveedor" es un selector de proveedores.
- Reponer stock (B10): el botón del encabezado de Compras abre la lista por
  proveedor. "Crear orden" abre el formulario de una OC nueva prellenado con
  ese proveedor, las cantidades elegidas y el último costo pagado (0 sin
  `product.view_cost`); al volver, la lista se recarga y lo pedido figura
  como "Llegan N". "Enviar al proveedor" manda el pedido por WhatsApp o por
  el menú de compartir.
- Modo demo: tres OCs de ejemplo (parcialmente recibida, vencida y con un
  pago QR; confirmada; borrador). Pagar desde caja registra la salida en la
  caja de demo. Recibir registra movimientos `purchase` en el stock de demo; el
  costo del producto no cambia (igual que el ingreso de demo).

## 13. Impacto en la web

Ninguno.

## 14. Origen en LaCase

`src/purchase/*` casi completo: entidades (`Supplier`, `PurchaseOrder`,
`PurchaseOrderLine`, `PurchasePayment`), servicios y DTOs,
`purchase-order-number.constant.ts`, y `receivePurchaseStock` con modos de
costo (`products-branches.service.ts`). Cambios: líneas por `variant_id`,
recepciones parciales (LaCase recibe todo de una vez), pagos con métodos del
negocio en lugar del enum fijo, secuencias sin `MAX()+1`.

## 15. Criterios de aceptación

- OC de 10 unidades a Bs 20: recibir 6 deja la OC `partially_received`, +6 en
  stock y, en modo `last`, costo 20; recibir 5 más responde
  `receiveQuantityExceeded`.
- En modo `average`, con 10 unidades a Bs 10 en stock, recibir 10 a Bs 20 deja
  el costo en Bs 15.
- Un pago de Bs 50 desde caja crea una salida de Bs 50 en esa sesión y baja el
  esperado.

## 16. Decisiones

- El costo promedio se calcula con el stock de **todo el negocio**, porque el
  costo es único por variante.
- Quien tiene `purchase.view` ve costos y totales de las compras, aunque no
  tenga `product.view_cost` (una OC sin montos no sirve). En el catálogo sigue
  rigiendo `product.view_cost`.
- El costo efectivo incluye el impuesto prorrateado (lo que de verdad costó
  cada unidad puesta en la tienda).
- Cancelar una OC parcialmente recibida la cierra como `received` con
  `closed_with_pending`, en lugar de un estado nuevo: lo recibido es real y
  se debe.
- La sucursal destino es obligatoria al crear: las rutas de compras son de
  negocio (sin `x-branch-id`), así que la app manda la sucursal activa.
