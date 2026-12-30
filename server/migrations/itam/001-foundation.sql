CREATE SEQUENCE itam_asset_number AS integer MAXVALUE 999999 NO CYCLE;

CREATE TABLE itam_asset_identity (
  asset_id bigint PRIMARY KEY CHECK (asset_id > 0),
  public_code text NOT NULL UNIQUE DEFAULT ('SMLG-IT-' || lpad(nextval('itam_asset_number')::text, 6, '0'))
    CHECK (public_code ~ '^SMLG-IT-[0-9]{6}$'),
  assigned_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE itam_asset_identifier (
  asset_id bigint NOT NULL REFERENCES itam_asset_identity(asset_id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('TAG', 'PREVIOUS')),
  value text NOT NULL CHECK (value = upper(btrim(value)) AND length(value) BETWEEN 1 AND 160),
  PRIMARY KEY (asset_id, kind, value)
);
CREATE INDEX itam_asset_identifier_value_idx ON itam_asset_identifier(value, asset_id);

CREATE TABLE itam_catalog (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('category', 'department', 'location', 'status')),
  site text NOT NULL DEFAULT '',
  code text NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  parent_id integer REFERENCES itam_catalog(id) ON DELETE RESTRICT,
  active boolean NOT NULL DEFAULT true,
  CHECK ((kind IN ('department', 'location')) = (site <> '')),
  CHECK (parent_id IS NULL OR kind IN ('category', 'location')),
  UNIQUE (kind, site, code)
);

INSERT INTO itam_catalog(kind, code, name) VALUES
  ('status', 'OPERATIVO', 'Operativo'), ('status', 'REPARACION', 'En reparación'),
  ('status', 'FUERA_SERVICIO', 'Fuera de servicio');

CREATE FUNCTION itam_identity_is_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'PIT01', MESSAGE = 'La identidad ITAM es permanente.';
END;
$$;
CREATE TRIGGER itam_identity_is_immutable BEFORE UPDATE OR DELETE ON itam_asset_identity
FOR EACH ROW EXECUTE FUNCTION itam_identity_is_immutable();

-- Protege también las rutas heredadas con el módulo apagado.
CREATE FUNCTION itam_guard_asset_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.data#>'{catalogos,sucursales}' IS DISTINCT FROM OLD.data#>'{catalogos,sucursales}'
    AND EXISTS (
      SELECT 1 FROM itam_catalog c WHERE c.site <> '' AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(COALESCE(NEW.data#>'{catalogos,sucursales}', '[]'::jsonb)) s
        WHERE s->>'code' = c.site
      )
    )
  THEN
    RAISE EXCEPTION USING ERRCODE = 'PIT05', MESSAGE = 'La sucursal tiene catálogos ITAM asociados.';
  END IF;
  IF NEW.data->'activos' IS NOT DISTINCT FROM OLD.data->'activos' THEN RETURN NEW; END IF;
  IF EXISTS (
    SELECT asset_id::text FROM itam_asset_identity
    EXCEPT
    SELECT a->>'id' FROM jsonb_array_elements(COALESCE(NEW.data->'activos', '[]'::jsonb)) a
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'PIT02', MESSAGE = 'El activo tiene identidad ITAM permanente.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(NEW.data->'activos') a
    CROSS JOIN LATERAL (VALUES ('location', a#>>'{itam,locationId}'), ('department', a#>>'{itam,departmentId}')) r(kind, id)
    WHERE r.id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM itam_catalog c
      WHERE c.id::text = r.id AND c.kind = r.kind AND c.site = a->>'sitio'
        AND (r.kind <> 'department' OR a->>'departamento' = c.code)
    )
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'PIT04', MESSAGE = 'La ubicación y el departamento deben pertenecer al sitio del activo.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(NEW.data->'activos') a
    JOIN itam_catalog c ON c.id::text = a#>>'{itam,statusId}'
    WHERE a->>'estado' IS DISTINCT FROM CASE WHEN c.code = 'OPERATIVO' THEN 'Operativo' ELSE 'Falla' END
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'PIT06', MESSAGE = 'Actualiza el estado del activo desde Gestión de activos.';
  END IF;
  IF current_setting('mesa.itam_enabled', true) = 'on' THEN
    INSERT INTO itam_asset_identity(asset_id)
    SELECT (a->>'id')::bigint
    FROM jsonb_array_elements(NEW.data->'activos') a
    WHERE NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(COALESCE(OLD.data->'activos', '[]'::jsonb)) b
      WHERE b->>'id' = a->>'id'
    ) AND NOT EXISTS (SELECT 1 FROM itam_asset_identity i WHERE i.asset_id::text = a->>'id')
    ORDER BY (a->>'id')::bigint;
  END IF;
  INSERT INTO itam_asset_identifier(asset_id, kind, value)
  SELECT i.asset_id, 'TAG', upper(btrim(a->>'tag'))
  FROM jsonb_array_elements(NEW.data->'activos') a
  JOIN itam_asset_identity i ON i.asset_id::text = a->>'id'
  WHERE length(btrim(a->>'tag')) BETWEEN 1 AND 160
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(COALESCE(OLD.data->'activos', '[]'::jsonb)) b
      WHERE b->>'id' = a->>'id' AND b->>'tag' = a->>'tag'
    )
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER itam_guard_asset_state BEFORE UPDATE OF data ON mesa_it_state
FOR EACH ROW EXECUTE FUNCTION itam_guard_asset_state();
