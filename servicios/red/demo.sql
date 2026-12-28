-- Personas y guarderías ficticias. Solo se cargan con DEMO=1 y se pueden repetir sin duplicar.
-- Estas cuentas no tienen clave: se entra con el botón de perfil de ejemplo.
INSERT INTO cuenta (id, correo, nombre_visible, canal, consentida_en) VALUES
  ('00000000-0000-4000-8000-000000000001', 'valeria@ejemplo.test', 'Valeria Cedeño', 'Recomendación', now()),
  ('00000000-0000-4000-8000-000000000002', 'marco@ejemplo.test', 'Marco Intriago', 'Instagram', now()),
  ('00000000-0000-4000-8000-000000000003', 'diego@ejemplo.test', 'Diego Loor', '', NULL),
  ('00000000-0000-4000-8000-000000000004', 'lucia@ejemplo.test', 'Lucía Vera', '', NULL),
  ('00000000-0000-4000-8000-000000000005', 'carmen@ejemplo.test', 'Carmen Zambrano', '', NULL),
  ('00000000-0000-4000-8000-000000000006', 'operaciones@ejemplo.test', 'Andrés Mora', '', NULL),
  ('00000000-0000-4000-8000-000000000007', 'atencion@ejemplo.test', 'Paola Ruiz', '', NULL)
ON CONFLICT DO NOTHING;
INSERT INTO rol_plataforma VALUES
  ('00000000-0000-4000-8000-000000000003', 'cuidador'), ('00000000-0000-4000-8000-000000000004', 'cuidador'),
  ('00000000-0000-4000-8000-000000000006', 'operaciones'), ('00000000-0000-4000-8000-000000000007', 'atencion')
ON CONFLICT DO NOTHING;
INSERT INTO aliado (id, nombre_publico) VALUES
  ('00000000-0000-4000-8000-000000000011', 'Patitas del Río'), ('00000000-0000-4000-8000-000000000012', 'Casa Jardín'),
  ('00000000-0000-4000-8000-000000000013', 'El Patio de Toto')
ON CONFLICT DO NOTHING;
INSERT INTO sede (id, aliado_id, nombre, activa, direccion, contacto, revisor) VALUES
  ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000011', 'Patitas del Río', true, 'Sector San Camilo', 'Carmen Zambrano', 'Andrés Mora'),
  ('00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000012', 'Casa Jardín', true, 'Sector El Guayacán', 'Rosa Peña', 'Andrés Mora'),
  ('00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000013', 'El Patio de Toto', false, 'Sector Venus del Río', 'Luis Arce', 'Andrés Mora')
ON CONFLICT DO NOTHING;
INSERT INTO aliado_verificacion (id, aliado_id, sede_id, responsable_id, resultado, evidencia_ref) VALUES
  ('00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000006', 'habilitada', 'Visita y ficha revisadas'),
  ('00000000-0000-4000-8000-000000000032', '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000006', 'habilitada', 'Visita y ficha revisadas')
ON CONFLICT DO NOTHING;
INSERT INTO personal_sede (cuenta_id, sede_id, rol) VALUES
  ('00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000021', 'sede'),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000021', 'cuidador')
ON CONFLICT DO NOTHING;
INSERT INTO mascota (id, dueno_id, nombre, especie, color, indicaciones_cuidado) VALUES
  ('00000000-0000-4000-8000-000000000041', '00000000-0000-4000-8000-000000000001', 'Canela', 'perro', '#c98a4b', 'Come a las 12:30, media taza. Le asustan los truenos.'),
  ('00000000-0000-4000-8000-000000000042', '00000000-0000-4000-8000-000000000001', 'Michi', 'gato', '#7d8794', 'Prefiere un lugar tranquilo, lejos de los perros.'),
  ('00000000-0000-4000-8000-000000000043', '00000000-0000-4000-8000-000000000002', 'Toby', 'perro', '#5b4636', 'Toma su pastilla a las 10:00 con comida.')
ON CONFLICT DO NOTHING;
