-- Esquema cuidado, según el diccionario 52.3 del informe y specs/006-cuidado-reportes/data-model.md.
-- Lo marcado con (+) no está en el informe y necesita la aprobación del equipo.

-- (+) Lo que `cuidado` recuerda de cada reserva. Llega con los eventos de `agenda`.
CREATE TABLE reserva_ref (
  reserva_id uuid PRIMARY KEY,
  sede_id uuid NOT NULL,
  dueno_id uuid NOT NULL,
  mascota jsonb NOT NULL,
  cancelada boolean NOT NULL DEFAULT false,
  visto_en timestamptz NOT NULL          -- hora del último evento: uno más viejo no lo pisa
);

CREATE TABLE jornada (                   -- (+)
  reserva_id uuid PRIMARY KEY REFERENCES reserva_ref (reserva_id),  -- una recepción por reserva
  recibida_en timestamptz NOT NULL DEFAULT now(),
  recibida_por_ref uuid NOT NULL,
  recibida_por text NOT NULL,
  entregada_en timestamptz,
  entregada_por_ref uuid,
  entregada_por text,
  entregada_a text,
  CHECK (entregada_en IS NULL OR entregada_en >= recibida_en),
  CHECK (num_nulls(entregada_en, entregada_por_ref, entregada_por, entregada_a) IN (0, 4))
);

CREATE TABLE reporte (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reserva_id uuid NOT NULL REFERENCES jornada (reserva_id),
  cuidador_id uuid NOT NULL,
  fecha_local date NOT NULL,
  resumen text NOT NULL DEFAULT '',
  publicado_en timestamptz,
  avisado_en timestamptz,                -- (+)
  consultado_en timestamptz,             -- (+)
  UNIQUE (reserva_id, fecha_local),
  CHECK (publicado_en IS NULL OR resumen <> '')
);

CREATE TABLE actividad (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporte_id uuid NOT NULL REFERENCES reporte (id),
  tipo text NOT NULL CHECK (tipo IN ('Alimentación', 'Paseo', 'Descanso', 'Juego', 'Aseo', 'Observación')),
  detalle text NOT NULL DEFAULT '',
  ocurrida_en timestamptz NOT NULL,
  autor_ref uuid NOT NULL,               -- (+)
  autor text NOT NULL                    -- (+)
);
CREATE INDEX ON actividad (reporte_id);

CREATE TABLE foto (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporte_id uuid NOT NULL REFERENCES reporte (id),
  clave_objeto text NOT NULL UNIQUE,
  tipo_mime text NOT NULL,
  bytes bigint NOT NULL,
  verificada_en timestamptz,
  creada_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON foto (reporte_id);

CREATE TABLE reporte_version (
  reporte_id uuid NOT NULL REFERENCES reporte (id),
  numero_version int NOT NULL,
  actor_ref uuid NOT NULL,
  actor text NOT NULL,                   -- (+)
  motivo text NOT NULL,
  resumen text NOT NULL,
  registrada_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reporte_id, numero_version)
);

CREATE TABLE evento_salida (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entidad_id uuid NOT NULL,
  tipo text NOT NULL,
  version_contrato int NOT NULL DEFAULT 1,
  datos jsonb NOT NULL,
  ocurrido_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  publicado_en timestamptz
);
CREATE INDEX ON evento_salida (ocurrido_en) WHERE publicado_en IS NULL;

CREATE TABLE evento_procesado (          -- (+)
  id uuid PRIMARY KEY,
  procesado_en timestamptz NOT NULL DEFAULT now()
);
