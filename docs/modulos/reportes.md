# Reportes y alertas

## 0. Ficha

| | |
|---|---|
| Fase backend | B10 |
| Features móviles | F15, F16 |
| Depende de | [ventas](ventas.md), [caja](caja.md), [inventario](inventario.md), [compras](compras.md) |
| Estado | Planificado (alcance preliminar) |

## 1. Objetivo

Que el dueño entienda su negocio: cuánto vende, qué se vende más, cuánto gana,
cómo cierran sus cajas y qué tiene que reponer.

## 2. Alcance preliminar

- Ventas por periodo (día, semana, mes), por sucursal, por método de pago y por
  vendedor.
- Productos y variantes más vendidos (unidades y monto).
- Margen bruto (precio − `unit_cost` guardado en la venta).
- Historial de cierres de caja con diferencias.
- Valor del inventario por sucursal (stock × costo).
- Cuentas por pagar a proveedores.
- Stock mínimo por variante y sucursal; lista de reposición (sugerir OC o
  enviar por WhatsApp al proveedor).
- Conteos de inventario con documento (`inventory_counts`, CI-0001).
- Exportar a CSV y Excel.

## 3. Fuera de alcance

Dashboards web, reportes programados por email, comparación entre negocios.

## 4. Reglas

- **REP-R1** Los días se calculan en la zona horaria del negocio con `sold_at`.
- **REP-R2** Las ventas anuladas no cuentan; las devoluciones se restan en el
  periodo en que ocurren.
- **REP-R3** El margen y el valor del inventario requieren `report.financial`.
- **REP-R4** Las consultas usan índices sobre (`business_id`, `branch_id`,
  `sold_at`); si hace falta, tablas resumen diarias.

## 6. Cómo los usa el panel (N10, propuesto)

El panel ya tiene las seis pantallas con datos simulados; los contratos están
en [panel-negocio.md](../paneles/panel-negocio.md) §7.10 (BN27). Decisiones
que tomó y que el backend puede confirmar:

- Agrupación por día, semana (desde el lunes) o mes, con los periodos vacíos
  incluidos en la serie.
- Por método de pago: lo cobrado con cada método menos lo devuelto con él.
- Margen: solo las líneas con `unit_cost`; lo vendido sin costo se informa
  aparte (`uncostedNet`).
- Cajas: por día de cierre; faltantes y sobrantes por cajero (quien cerró).
- Inventario: stock de hoy (los negativos cuentan como 0) × costo y × precio.
- Por pagar: antigüedad por días vencidos (al día, 1–30, 31–60, más de 60).

## 7–16

Se completan al iniciar B10. Origen en LaCase: `src/reports/shared/helpers/*`
(rangos de fecha, zona horaria, agrupaciones) y `src/reports/{sales,inventory,purchases}`
como referencia.
