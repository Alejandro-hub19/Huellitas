-- =====================================================================
-- Los 5 SELECT del microservicio de Clientes y Créditos
-- Se pueden probar directo en la base (pgAdmin, DBeaver o psql).
-- Son las mismas consultas que usa api/main.py.
-- =====================================================================


-- 1) /clientes
--    Lista de clientes con país y ciudad
SELECT customer_id  AS id,
       company_name AS empresa,
       contact_name AS contacto,
       city         AS ciudad,
       country      AS pais
FROM customers
ORDER BY company_name;


-- 2) /clientes/{id}/facturas
--    Facturas de un cliente con su total
SELECT o.order_id   AS factura,
       o.order_date AS fecha,
       ROUND(SUM(d.unit_price * d.quantity * (1 - d.discount)), 2) AS total
FROM orders o
JOIN order_details d ON d.order_id = o.order_id
WHERE o.customer_id = 'ALFKI'          -- cliente a consultar
GROUP BY o.order_id, o.order_date
ORDER BY o.order_date;


-- 3) /facturas/{id}
--    Detalle de una factura: productos, cantidades y precios
SELECT p.product_name AS producto,
       d.quantity     AS cantidad,
       d.unit_price   AS precio_unitario,
       d.discount     AS descuento,
       ROUND(d.unit_price * d.quantity * (1 - d.discount), 2) AS subtotal
FROM order_details d
JOIN products p ON p.product_id = d.product_id
WHERE d.order_id = 10248               -- factura a consultar
ORDER BY p.product_name;


-- 4) /facturas/{id}/pagos
--    Pagos o abonos de una factura y su saldo
--    (a) los pagos
SELECT pago_id    AS pago,
       fecha_pago AS fecha,
       monto,
       metodo
FROM pagos
WHERE order_id = 10249
ORDER BY fecha_pago;

--    (b) el resumen: total, pagado y saldo
SELECT t.total,
       COALESCE(pg.pagado, 0)           AS pagado,
       t.total - COALESCE(pg.pagado, 0) AS saldo
FROM (SELECT ROUND(SUM(unit_price * quantity * (1 - discount)), 2) AS total
      FROM order_details WHERE order_id = 10249) t
CROSS JOIN (SELECT SUM(monto) AS pagado
            FROM pagos WHERE order_id = 10249) pg;


-- 5) /creditos/pendientes
--    Clientes con deuda, ordenados de mayor a menor
WITH totales AS (
    SELECT o.order_id, o.customer_id,
           SUM(d.unit_price * d.quantity * (1 - d.discount)) AS total
    FROM orders o
    JOIN order_details d ON d.order_id = o.order_id
    GROUP BY o.order_id, o.customer_id
),
pagado AS (
    SELECT order_id, SUM(monto) AS pagado
    FROM pagos
    GROUP BY order_id
)
SELECT c.customer_id  AS id,
       c.company_name AS empresa,
       c.country      AS pais,
       ROUND(SUM(t.total), 2)                              AS total_facturado,
       ROUND(SUM(COALESCE(p.pagado, 0)), 2)                AS total_pagado,
       ROUND(SUM(t.total - COALESCE(p.pagado, 0)), 2)      AS saldo,
       COUNT(*) FILTER (WHERE t.total - COALESCE(p.pagado, 0) > 0) AS facturas_pendientes
FROM totales t
JOIN customers c ON c.customer_id = t.customer_id
LEFT JOIN pagado p ON p.order_id = t.order_id
GROUP BY c.customer_id, c.company_name, c.country
HAVING SUM(t.total - COALESCE(p.pagado, 0)) > 0
ORDER BY saldo DESC;
