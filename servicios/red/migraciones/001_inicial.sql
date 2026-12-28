-- Esquema red, según el diccionario 52.1 del informe.
-- Lo marcado con (+) no está en el informe y necesita la aprobación del equipo.
CREATE TABLE cuenta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  correo text NOT NULL,
  nombre_visible text NOT NULL,
  estado text NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'suspendida')),
  creada_en timestamptz NOT NULL DEFAULT now(),
  canal text NOT NULL DEFAULT '',        -- (+) cómo conoció Huellitas
  consentida_en timestamptz              -- (+) cuándo aceptó el uso de sus datos
);
CREATE UNIQUE INDEX cuenta_correo ON cuenta (lower(correo));

-- (+) El informe no dice dónde va la clave de acceso. Se guarda solo su resumen scrypt.
CREATE TABLE credencial (
  cuenta_id uuid PRIMARY KEY REFERENCES cuenta (id),
  sal bytea NOT NULL,
  resumen bytea NOT NULL,
  fallos int NOT NULL DEFAULT 0,
  bloqueada_hasta timestamptz
);

CREATE TABLE rol_plataforma (
  cuenta_id uuid NOT NULL REFERENCES cuenta (id),
  rol text NOT NULL CHECK (rol IN ('cuidador', 'operaciones', 'atencion')),
  PRIMARY KEY (cuenta_id, rol)
);

CREATE TABLE aliado (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_publico text NOT NULL,
  estado text NOT NULL DEFAULT 'activo',
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sede (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aliado_id uuid NOT NULL REFERENCES aliado (id),
  nombre text NOT NULL,
  pais text NOT NULL DEFAULT 'EC',
  ciudad text NOT NULL DEFAULT 'Quevedo',
  zona_horaria text NOT NULL DEFAULT 'America/Guayaquil',
  activa boolean NOT NULL DEFAULT false,
  direccion text NOT NULL,               -- (+)
  contacto text NOT NULL,                -- (+)
  revisor text NOT NULL,                 -- (+)
  UNIQUE (aliado_id, id),
  UNIQUE (aliado_id, nombre)
);
CREATE UNIQUE INDEX sede_nombre ON sede (lower(nombre));

CREATE TABLE aliado_verificacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aliado_id uuid NOT NULL REFERENCES aliado (id),
  sede_id uuid REFERENCES sede (id),
  responsable_id uuid NOT NULL REFERENCES cuenta (id),
  resultado text NOT NULL CHECK (resultado IN ('habilitada', 'pausada')),
  evidencia_ref text NOT NULL,
  verificada_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (aliado_id, sede_id) REFERENCES sede (aliado_id, id)
);

CREATE TABLE personal_sede (
  cuenta_id uuid NOT NULL REFERENCES cuenta (id),
  sede_id uuid NOT NULL REFERENCES sede (id),
  rol text NOT NULL CHECK (rol IN ('cuidador', 'sede')),
  activo boolean NOT NULL DEFAULT true,
  PRIMARY KEY (cuenta_id, sede_id, rol)
);

CREATE TABLE mascota (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno_id uuid NOT NULL REFERENCES cuenta (id),
  nombre text NOT NULL,
  especie text NOT NULL CHECK (especie IN ('perro', 'gato')),
  indicaciones_cuidado text NOT NULL DEFAULT '',
  activa boolean NOT NULL DEFAULT true,
  color text NOT NULL DEFAULT '#c98a4b' CHECK (color ~ '^#[0-9a-fA-F]{6}$')  -- (+) para su dibujo
);
CREATE INDEX ON mascota (dueno_id);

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
