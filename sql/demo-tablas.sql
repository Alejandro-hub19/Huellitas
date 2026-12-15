-- =====================================================================
-- Para MOSTRAR las tablas en la exposicion: un SELECT por cada una
-- (clientes, facturas, pagos y creditos).
--
-- Con los contenedores levantados:
--   docker exec db psql -U postgres -d northwind -f /sql/demo-tablas.sql
--
-- O copiar y pegar cada SELECT en DBeaver / pgAdmin
--   (servidor localhost, puerto 5433, usuario postgres, clave postgres, base northwind)
-- =====================================================================

\echo
\echo '=== CLIENTES: tabla customers ==='
SELECT customer_id  AS id,
       company_name AS empresa,
       city         AS ciudad,
       country      AS pais
FROM customers
ORDER BY company_name;

\echo
\echo '=== FACTURAS: tabla orders, con el total de cada una ==='
SELECT o.order_id   AS factura,
       o.customer_id AS cliente,
       o.order_date AS fecha,
       ROUND(SUM(d.unit_price * d.quantity * (1 - d.discount)), 2) AS total
FROM orders o
JOIN order_details d ON d.order_id = o.order_id
GROUP BY o.order_id, o.customer_id, o.order_date
ORDER BY o.order_id;

\echo
\echo '=== PAGOS: tabla pagos (la que se creo para el proyecto) ==='
SELECT pago_id    AS pago,
       order_id   AS factura,
       fecha_pago AS fecha,
       monto,
       metodo
FROM pagos
ORDER BY order_id, fecha_pago;

\echo
\echo '=== CREDITOS: saldo de cada factura = total - pagos ==='
SELECT t.order_id AS factura,
       t.customer_id AS cliente,
       ROUND(t.total, 2)                         AS total,
       ROUND(COALESCE(p.pagado, 0), 2)           AS pagado,
       ROUND(t.total - COALESCE(p.pagado, 0), 2) AS saldo
FROM (SELECT o.order_id, o.customer_id,
             SUM(d.unit_price * d.quantity * (1 - d.discount)) AS total
      FROM orders o
      JOIN order_details d ON d.order_id = o.order_id
      GROUP BY o.order_id, o.customer_id) t
LEFT JOIN (SELECT order_id, SUM(monto) AS pagado
           FROM pagos
           GROUP BY order_id) p ON p.order_id = t.order_id
ORDER BY t.order_id;

\echo
\echo '=== CREDITOS PENDIENTES: clientes con deuda, de mayor a menor (consulta 5) ==='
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
       ROUND(SUM(t.total), 2)                         AS total_facturado,
       ROUND(SUM(COALESCE(p.pagado, 0)), 2)           AS total_pagado,
       ROUND(SUM(t.total - COALESCE(p.pagado, 0)), 2) AS saldo
FROM totales t
JOIN customers c ON c.customer_id = t.customer_id
LEFT JOIN pagado p ON p.order_id = t.order_id
GROUP BY c.customer_id, c.company_name
HAVING SUM(t.total - COALESCE(p.pagado, 0)) > 0
ORDER BY saldo DESC;
