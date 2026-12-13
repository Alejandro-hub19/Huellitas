-- =====================================================================
-- Northwind (versión reducida) para el prototipo del Grupo 5
-- Tablas: customers, products, orders, order_details
-- Se usan los mismos nombres de tablas y columnas de Northwind para
-- que las consultas sirvan también con la base completa.
-- =====================================================================

CREATE TABLE customers (
    customer_id   CHAR(5)      PRIMARY KEY,
    company_name  VARCHAR(40)  NOT NULL,
    contact_name  VARCHAR(30),
    city          VARCHAR(15),
    country       VARCHAR(15)
);

CREATE TABLE products (
    product_id    INT          PRIMARY KEY,
    product_name  VARCHAR(40)  NOT NULL,
    unit_price    NUMERIC(10,2) NOT NULL
);

CREATE TABLE orders (
    order_id      INT          PRIMARY KEY,
    customer_id   CHAR(5)      NOT NULL REFERENCES customers(customer_id),
    order_date    DATE         NOT NULL
);

CREATE TABLE order_details (
    order_id      INT           NOT NULL REFERENCES orders(order_id),
    product_id    INT           NOT NULL REFERENCES products(product_id),
    unit_price    NUMERIC(10,2) NOT NULL,
    quantity      INT           NOT NULL,
    discount      NUMERIC(4,2)  NOT NULL DEFAULT 0,
    PRIMARY KEY (order_id, product_id)
);

-- ---------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------
INSERT INTO customers VALUES
('ALFKI', 'Alfreds Futterkiste',               'Maria Anders',       'Berlin',      'Germany'),
('ANATR', 'Ana Trujillo Emparedados y helados','Ana Trujillo',       'México D.F.', 'Mexico'),
('ANTON', 'Antonio Moreno Taquería',           'Antonio Moreno',     'México D.F.', 'Mexico'),
('AROUT', 'Around the Horn',                   'Thomas Hardy',       'London',      'UK'),
('BERGS', 'Berglunds snabbköp',                'Christina Berglund', 'Luleå',       'Sweden'),
('BLAUS', 'Blauer See Delikatessen',           'Hanna Moos',         'Mannheim',    'Germany'),
('BONAP', 'Bon app''',                         'Laurence Lebihan',   'Marseille',   'France'),
('ERNSH', 'Ernst Handel',                      'Roland Mendel',      'Graz',        'Austria'),
('FOLKO', 'Folk och fä HB',                    'Maria Larsson',      'Bräcke',      'Sweden'),
('HANAR', 'Hanari Carnes',                     'Mario Pontes',       'Rio de Janeiro','Brazil'),
('QUICK', 'QUICK-Stop',                        'Horst Kloss',        'Cunewalde',   'Germany'),
('SAVEA', 'Save-a-lot Markets',                'Jose Pavarotti',     'Boise',       'USA');

-- ---------------------------------------------------------------------
-- Productos
-- ---------------------------------------------------------------------
INSERT INTO products VALUES
(1,  'Chai',                             18.00),
(2,  'Chang',                            19.00),
(3,  'Aniseed Syrup',                    10.00),
(4,  'Chef Anton''s Cajun Seasoning',    22.00),
(5,  'Grandma''s Boysenberry Spread',    25.00),
(6,  'Uncle Bob''s Organic Dried Pears', 30.00),
(7,  'Northwoods Cranberry Sauce',       40.00),
(8,  'Mishi Kobe Niku',                  97.00),
(9,  'Ikura',                            31.00),
(10, 'Queso Cabrales',                   21.00),
(11, 'Queso Manchego La Pastora',        38.00),
(12, 'Konbu',                             6.00);

-- ---------------------------------------------------------------------
-- Facturas (orders)
-- ---------------------------------------------------------------------
INSERT INTO orders VALUES
(10248, 'ALFKI', '2026-07-04'),
(10249, 'ALFKI', '2026-07-15'),
(10250, 'ALFKI', '2026-08-02'),
(10251, 'ANATR', '2026-07-08'),
(10252, 'ANATR', '2026-08-20'),
(10253, 'ANTON', '2026-07-10'),
(10254, 'ANTON', '2026-09-01'),
(10255, 'AROUT', '2026-07-12'),
(10256, 'AROUT', '2026-08-15'),
(10257, 'BERGS', '2026-07-16'),
(10258, 'BERGS', '2026-09-10'),
(10259, 'BLAUS', '2026-07-18'),
(10260, 'BONAP', '2026-07-19'),
(10261, 'BONAP', '2026-08-28'),
(10262, 'ERNSH', '2026-07-22'),
(10263, 'ERNSH', '2026-08-05'),
(10264, 'ERNSH', '2026-09-15'),
(10265, 'FOLKO', '2026-07-25'),
(10266, 'HANAR', '2026-07-26'),
(10267, 'HANAR', '2026-09-20'),
(10268, 'QUICK', '2026-07-30'),
(10269, 'QUICK', '2026-08-10'),
(10270, 'SAVEA', '2026-08-01'),
(10271, 'SAVEA', '2026-10-01');

-- ---------------------------------------------------------------------
-- Detalle de facturas (order_details)
-- ---------------------------------------------------------------------
INSERT INTO order_details (order_id, product_id, unit_price, quantity) VALUES
(10248, 1, 18.00, 10), (10248, 3, 10.00, 5),     -- total 230
(10249, 8, 97.00, 2),  (10249, 12, 6.00, 10),    -- total 254
(10250, 5, 25.00, 4),                            -- total 100
(10251, 2, 19.00, 6),  (10251, 10, 21.00, 5),    -- total 219
(10252, 6, 30.00, 3),                            -- total 90
(10253, 7, 40.00, 5),  (10253, 9, 31.00, 4),     -- total 324
(10254, 11, 38.00, 3), (10254, 1, 18.00, 5),     -- total 204
(10255, 8, 97.00, 5),                            -- total 485
(10256, 4, 22.00, 10), (10256, 3, 10.00, 8),     -- total 300
(10257, 2, 19.00, 20), (10257, 12, 6.00, 15),    -- total 470
(10258, 9, 31.00, 6),                            -- total 186
(10259, 10, 21.00, 4), (10259, 5, 25.00, 2),     -- total 134
(10260, 8, 97.00, 3),  (10260, 11, 38.00, 4),    -- total 443
(10261, 7, 40.00, 2),                            -- total 80
(10262, 8, 97.00, 10), (10262, 6, 30.00, 10),    -- total 1270
(10263, 1, 18.00, 30), (10263, 2, 19.00, 30),    -- total 1110
(10264, 11, 38.00, 10),                          -- total 380
(10265, 4, 22.00, 6),  (10265, 12, 6.00, 20),    -- total 252
(10266, 9, 31.00, 10), (10266, 10, 21.00, 10),   -- total 520
(10267, 3, 10.00, 12),                           -- total 120
(10268, 8, 97.00, 8),  (10268, 7, 40.00, 6),     -- total 1016
(10269, 5, 25.00, 12), (10269, 11, 38.00, 6),    -- total 528
(10270, 2, 19.00, 15), (10270, 6, 30.00, 8),     -- total 525
(10271, 1, 18.00, 12);                           -- total 216
