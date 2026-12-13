-- =====================================================================
-- Tabla extra: Pagos
-- Northwind no trae pagos ni créditos. Esta tabla guarda los abonos
-- que hace cada cliente a sus facturas, para poder calcular el saldo.
--   saldo = total de la factura - suma de sus pagos
-- =====================================================================

CREATE TABLE pagos (
    pago_id     SERIAL        PRIMARY KEY,
    order_id    INT           NOT NULL REFERENCES orders(order_id),
    fecha_pago  DATE          NOT NULL,
    monto       NUMERIC(10,2) NOT NULL CHECK (monto > 0),
    metodo      VARCHAR(20)   NOT NULL DEFAULT 'Transferencia'
);

-- Datos de prueba: unas facturas pagadas completas, otras con abonos
-- parciales y otras sin ningún pago.
INSERT INTO pagos (order_id, fecha_pago, monto, metodo) VALUES
-- ALFKI  (saldo final 200)
(10248, '2026-07-20', 230.00, 'Transferencia'),   -- pagada
(10249, '2026-07-30', 100.00, 'Efectivo'),        -- abono
(10249, '2026-08-15',  54.00, 'Efectivo'),        -- abono, saldo 100
-- 10250 sin pagos, saldo 100

-- ANATR  (saldo final 0)
(10251, '2026-07-25', 219.00, 'Tarjeta'),
(10252, '2026-09-01',  90.00, 'Tarjeta'),

-- ANTON  (saldo final 328)
(10253, '2026-07-28', 200.00, 'Transferencia'),   -- saldo 124
-- 10254 sin pagos, saldo 204

-- AROUT  (saldo final 150)
(10255, '2026-07-25', 250.00, 'Transferencia'),
(10255, '2026-08-10', 235.00, 'Transferencia'),   -- pagada
(10256, '2026-09-01', 150.00, 'Cheque'),          -- saldo 150

-- BERGS  (saldo final 0)
(10257, '2026-08-01', 470.00, 'Transferencia'),
(10258, '2026-09-25', 186.00, 'Transferencia'),

-- BLAUS  (saldo final 134): 10259 sin pagos

-- BONAP  (saldo final 200)
(10260, '2026-08-05', 243.00, 'Efectivo'),        -- saldo 200
(10261, '2026-09-10',  80.00, 'Efectivo'),        -- pagada

-- ERNSH  (saldo final 1360, el mayor deudor)
(10262, '2026-08-01', 500.00, 'Transferencia'),
(10262, '2026-09-01', 300.00, 'Transferencia'),   -- saldo 470
(10263, '2026-08-30', 600.00, 'Cheque'),          -- saldo 510
-- 10264 sin pagos, saldo 380

-- FOLKO  (saldo final 0)
(10265, '2026-08-10', 252.00, 'Tarjeta'),

-- HANAR  (saldo final 320)
(10266, '2026-08-15', 320.00, 'Transferencia'),   -- saldo 200
-- 10267 sin pagos, saldo 120

-- QUICK  (saldo final 944)
(10268, '2026-08-15', 400.00, 'Transferencia'),
(10268, '2026-09-15', 200.00, 'Transferencia'),   -- saldo 416
-- 10269 sin pagos, saldo 528

-- SAVEA  (saldo final 216)
(10270, '2026-08-20', 525.00, 'Tarjeta');         -- pagada
-- 10271 sin pagos, saldo 216
