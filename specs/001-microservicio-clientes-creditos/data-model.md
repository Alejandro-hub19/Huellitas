# Modelo de datos

## Diagrama

```mermaid
erDiagram
    customers ||--o{ orders : "realiza"
    orders ||--|{ order_details : "contiene"
    products ||--o{ order_details : "se vende en"
    orders ||--o{ pagos : "recibe"

    customers {
        char5 customer_id PK
        varchar company_name
        varchar contact_name
        varchar city
        varchar country
    }
    products {
        int product_id PK
        varchar product_name
        numeric unit_price
    }
    orders {
        int order_id PK
        char5 customer_id FK
        date order_date
    }
    order_details {
        int order_id PK
        int product_id PK
        numeric unit_price
        int quantity
        numeric discount
    }
    pagos {
        serial pago_id PK
        int order_id FK
        date fecha_pago
        numeric monto
        varchar metodo
    }
```

Las 4 primeras tablas son de Northwind (versión reducida, con los mismos nombres). `pagos` es la tabla agregada por el Grupo 5.

## Tabla `pagos` (nueva)

| Columna | Tipo | Reglas |
|---|---|---|
| `pago_id` | SERIAL | Clave primaria |
| `order_id` | INT | Obligatorio; referencia a `orders(order_id)` |
| `fecha_pago` | DATE | Obligatorio |
| `monto` | NUMERIC(10,2) | Obligatorio; debe ser mayor que 0 |
| `metodo` | VARCHAR(20) | Por defecto `Transferencia`; en los datos de prueba: Efectivo, Tarjeta, Transferencia o Cheque |

## Valores derivados

| Valor | Fórmula |
|---|---|
| Subtotal de línea | `unit_price × quantity × (1 − discount)` |
| Total de factura | suma de los subtotales de sus líneas |
| Pagado | suma de `pagos.monto` de la factura (0 si no hay pagos) |
| **Saldo** | `total − pagado` |
| Deuda de un cliente | suma de los saldos de sus facturas |

## Datos de prueba

| Tabla | Registros |
|---|---|
| `customers` | 12 |
| `products` | 12 |
| `orders` | 24 (facturas 10248 a 10271) |
| `order_details` | 40 |
| `pagos` | 21 |

Situaciones cubiertas:

- **Pagada completa**: factura 10248 (total 230,00, un pago de 230,00).
- **Abono parcial**: factura 10249 (total 254,00, pagos de 100,00 y 54,00, saldo 100,00).
- **Sin pagos**: factura 10250 (total 100,00, saldo 100,00).
- **Mayor deudor**: Ernst Handel (ERNSH), saldo 1 360,00.
- **Clientes sin deuda**: ANATR, BERGS y FOLKO.

## Reglas

- Una factura pertenece a un solo cliente.
- Un pago pertenece a una sola factura.
- No se aceptan pagos de monto cero o negativo.
- El saldo nunca se almacena.
