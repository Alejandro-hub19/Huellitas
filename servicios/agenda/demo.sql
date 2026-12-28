-- Oferta ficticia de las próximas dos semanas. Al arrancar otra vez solo agrega los días que falten.
INSERT INTO recurso (id, sede_id, nombre) VALUES
  ('00000000-0000-4000-8000-000000000051', '00000000-0000-4000-8000-000000000021', 'Patio'),
  ('00000000-0000-4000-8000-000000000052', '00000000-0000-4000-8000-000000000021', 'Sala tranquila'),
  ('00000000-0000-4000-8000-000000000053', '00000000-0000-4000-8000-000000000022', 'Jardín')
ON CONFLICT DO NOTHING;
INSERT INTO servicio (id, recurso_id, nombre, precio_menor, especies) VALUES
  ('00000000-0000-4000-8000-000000000061', '00000000-0000-4000-8000-000000000051', 'Guardería de día', 1200, '{perro}'),
  ('00000000-0000-4000-8000-000000000062', '00000000-0000-4000-8000-000000000052', 'Día para gatos', 1200, '{gato}'),
  ('00000000-0000-4000-8000-000000000063', '00000000-0000-4000-8000-000000000053', 'Guardería de día', 1500, '{perro,gato}')
ON CONFLICT DO NOTHING;
INSERT INTO politica_version (id, servicio_id, version, condiciones) VALUES
  ('00000000-0000-4000-8000-000000000071', '00000000-0000-4000-8000-000000000061', 1, '{"texto": "Trae carné de vacunas. Cancela antes de la llegada y revisamos tu devolución."}'),
  ('00000000-0000-4000-8000-000000000072', '00000000-0000-4000-8000-000000000062', 1, '{"texto": "Trae su transportadora. Cancela antes de la llegada y revisamos tu devolución."}'),
  ('00000000-0000-4000-8000-000000000073', '00000000-0000-4000-8000-000000000063', 1, '{"texto": "Trae su comida en porciones. Cancela antes de la llegada y revisamos tu devolución."}')
ON CONFLICT DO NOTHING;
INSERT INTO franja (recurso_id, periodo, capacidad)
SELECT r.id::uuid, tstzrange((dia + r.desde) AT TIME ZONE 'America/Guayaquil', (dia + time '23:30') AT TIME ZONE 'America/Guayaquil'),
       CASE WHEN r.cupos = 6 AND dia = hoy + 1 THEN 1 ELSE r.cupos END
FROM (SELECT (now() AT TIME ZONE 'America/Guayaquil')::date AS hoy) h,
     LATERAL (SELECT hoy + n AS dia FROM generate_series(0, 14) n) d,
     (VALUES ('00000000-0000-4000-8000-000000000051', time '07:00', 6), ('00000000-0000-4000-8000-000000000052', time '07:00', 2),
             ('00000000-0000-4000-8000-000000000053', time '08:00', 4)) r (id, desde, cupos)
ON CONFLICT DO NOTHING;

-- Canela y Toby tienen reserva para hoy, así la guardería ya tiene a quién recibir.
WITH hoy AS (
  SELECT f.id AS franja_id FROM franja f
  WHERE f.recurso_id = '00000000-0000-4000-8000-000000000051' AND f.periodo @> ((now() AT TIME ZONE 'America/Guayaquil')::date + time '12:00') AT TIME ZONE 'America/Guayaquil'
    AND NOT EXISTS (SELECT 1 FROM reserva_franja x WHERE x.franja_id = f.id)
), nuevas AS (
  INSERT INTO reserva (recurso_id, servicio_id, dueno_id, mascota_id, clave_solicitud, estado, importe_menor, moneda, comision_puntos_base)
  SELECT '00000000-0000-4000-8000-000000000051', '00000000-0000-4000-8000-000000000061', q.dueno::uuid, q.mascota::uuid, gen_random_uuid(), 'confirmada', 1200, 'USD', 1500
  FROM hoy, (VALUES ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000041'),
                    ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000043')) q (dueno, mascota)
  RETURNING id, dueno_id, mascota_id
), asigna AS (
  INSERT INTO reserva_franja (recurso_id, reserva_id, franja_id) SELECT '00000000-0000-4000-8000-000000000051', n.id, h.franja_id FROM nuevas n, hoy h
), fotos AS (
  SELECT n.id, jsonb_build_object('mascota', m.datos, 'dueno_nombre', m.dueno, 'sede_nombre', 'Patitas del Río', 'servicio', 'Guardería de día', 'indicaciones', m.indicaciones,
    'condiciones', 'Trae carné de vacunas. Cancela antes de la llegada y revisamos tu devolución.') AS cotizacion, n.dueno_id
  FROM nuevas n JOIN (VALUES
    ('00000000-0000-4000-8000-000000000041'::uuid, 'Valeria Cedeño', 'Come a las 12:30, media taza. Le asustan los truenos.', '{"id": "00000000-0000-4000-8000-000000000041", "nombre": "Canela", "especie": "perro", "color": "#c98a4b"}'::jsonb),
    ('00000000-0000-4000-8000-000000000043'::uuid, 'Marco Intriago', 'Toma su pastilla a las 10:00 con comida.', '{"id": "00000000-0000-4000-8000-000000000043", "nombre": "Toby", "especie": "perro", "color": "#5b4636"}'::jsonb)
  ) m (id, dueno, indicaciones, datos) ON m.id = n.mascota_id
), acuerdo AS (
  INSERT INTO condiciones_reserva (reserva_id, servicio_id, politica_id, cotizacion_snapshot)
  SELECT id, '00000000-0000-4000-8000-000000000061', '00000000-0000-4000-8000-000000000071', cotizacion FROM fotos
), rastro AS (
  INSERT INTO historial_reserva (reserva_id, estado) SELECT id, 'confirmada' FROM fotos
)
INSERT INTO evento_salida (entidad_id, tipo, datos)
SELECT id, 'ReservaConfirmada', jsonb_build_object('sede_id', '00000000-0000-4000-8000-000000000021', 'dueno_id', dueno_id, 'mascota', cotizacion->'mascota') FROM fotos;
