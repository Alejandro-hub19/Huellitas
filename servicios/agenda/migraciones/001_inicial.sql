-- Esquema agenda, según el diccionario 52.2 del informe.
-- Lo marcado con (+) no está en el informe y necesita la aprobación del equipo.
CREATE TABLE recurso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid NOT NULL,                 -- pertenece a red: se comprueba por contrato
  nombre text NOT NULL,
  UNIQUE (sede_id, nombre)
);

CREATE TABLE franja (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recurso_id uuid NOT NULL REFERENCES recurso (id),
  periodo tstzrange NOT NULL CHECK (NOT isempty(periodo)),
  capacidad int NOT NULL CHECK (capacidad >= 0),
  UNIQUE (recurso_id, id),
  EXCLUDE USING gist (recurso_id WITH =, periodo WITH &&)
);

CREATE TABLE servicio (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recurso_id uuid NOT NULL REFERENCES recurso (id),
  tipo text NOT NULL DEFAULT 'guarderia',
  nombre text NOT NULL,
  unidad_cobro text NOT NULL DEFAULT 'jornada',
  precio_menor bigint NOT NULL CHECK (precio_menor > 0),
  moneda text NOT NULL DEFAULT 'USD',
  activo boolean NOT NULL DEFAULT true,
  especies text[] NOT NULL CHECK (cardinality(especies) > 0 AND especies <@ ARRAY['perro', 'gato']),  -- (+)
  UNIQUE (recurso_id, id)
);

CREATE TABLE politica_version (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  servicio_id uuid NOT NULL REFERENCES servicio (id),
  version int NOT NULL,
  vigente_desde timestamptz NOT NULL DEFAULT now(),
  condiciones jsonb NOT NULL,
  UNIQUE (servicio_id, id),
  UNIQUE (servicio_id, version)
);

CREATE TABLE reserva (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recurso_id uuid NOT NULL,
  servicio_id uuid NOT NULL,
  dueno_id uuid NOT NULL,
  mascota_id uuid NOT NULL,
  clave_solicitud uuid NOT NULL,
  estado text NOT NULL CHECK (estado IN ('retenida', 'confirmada', 'en_curso', 'completada', 'vencida', 'cancelada')),
  importe_menor bigint NOT NULL,
  moneda text NOT NULL,
  comision_puntos_base int NOT NULL,
  retencion_vence_en timestamptz,
  creada_en timestamptz NOT NULL DEFAULT now(),
  completada_en timestamptz,
  FOREIGN KEY (recurso_id, servicio_id) REFERENCES servicio (recurso_id, id),
  UNIQUE (dueno_id, clave_solicitud),
  UNIQUE (recurso_id, id),
  UNIQUE (servicio_id, id)
);
CREATE INDEX ON reserva (retencion_vence_en) WHERE estado = 'retenida';

CREATE TABLE reserva_franja (
  recurso_id uuid NOT NULL,
  reserva_id uuid NOT NULL,
  franja_id uuid NOT NULL,
  unidades int NOT NULL DEFAULT 1 CHECK (unidades > 0),
  PRIMARY KEY (reserva_id, franja_id),
  FOREIGN KEY (recurso_id, franja_id) REFERENCES franja (recurso_id, id),
  FOREIGN KEY (recurso_id, reserva_id) REFERENCES reserva (recurso_id, id)
);
CREATE INDEX ON reserva_franja (franja_id);

CREATE TABLE condiciones_reserva (
  reserva_id uuid PRIMARY KEY,
  servicio_id uuid NOT NULL,
  politica_id uuid NOT NULL,
  aceptada_en timestamptz NOT NULL DEFAULT now(),
  cotizacion_snapshot jsonb NOT NULL,    -- lo que la persona vio y aceptó, sin cambios posteriores
  FOREIGN KEY (servicio_id, politica_id) REFERENCES politica_version (servicio_id, id),
  FOREIGN KEY (servicio_id, reserva_id) REFERENCES reserva (servicio_id, id)
);

CREATE TABLE cancelacion (
  reserva_id uuid PRIMARY KEY REFERENCES reserva (id),
  solicitante_id uuid NOT NULL,
  motivo text NOT NULL,
  recibida_en timestamptz NOT NULL DEFAULT now(),
  resuelta_en timestamptz,
  resultado text CHECK (resultado IN ('aprobada', 'rechazada')),
  respuesta text NOT NULL DEFAULT ''     -- (+) lo que se le contesta al dueño
);

CREATE TABLE historial_reserva (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reserva_id uuid NOT NULL REFERENCES reserva (id),
  actor_id uuid,
  estado text NOT NULL,
  motivo text,
  ocurrido_en timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ON historial_reserva (reserva_id);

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

-- (+) Un evento repetido no se aplica dos veces.
CREATE TABLE evento_procesado (
  id uuid PRIMARY KEY,
  procesado_en timestamptz NOT NULL DEFAULT now()
);
