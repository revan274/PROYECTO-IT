-- Aditiva: conserva las identidades técnicas SMLG-IT y todos los tags anteriores.
CREATE TABLE itam_asset_label_code (
  asset_id bigint PRIMARY KEY REFERENCES itam_asset_identity(asset_id) ON DELETE RESTRICT,
  code text NOT NULL UNIQUE CHECK (length(code) <= 32 AND code ~ '^[A-Z0-9]+(-[A-Z0-9]+)+$'),
  assigned_by bigint NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER itam_label_code_is_immutable BEFORE UPDATE OR DELETE ON itam_asset_label_code
FOR EACH ROW EXECUTE FUNCTION itam_identity_is_immutable();

CREATE TABLE itam_label_batch (
  id uuid PRIMARY KEY,
  actor_id bigint NOT NULL,
  actor_name text NOT NULL,
  request_key uuid NOT NULL,
  request_fingerprint text NOT NULL,
  template text NOT NULL,
  reason text NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  copies integer NOT NULL CHECK (copies BETWEEN 1 AND 10),
  total integer NOT NULL CHECK (total BETWEEN 1 AND 100),
  pdf bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(actor_id, request_key)
);
CREATE TABLE itam_label_issue (
  batch_id uuid NOT NULL REFERENCES itam_label_batch(id) ON DELETE RESTRICT,
  asset_id bigint NOT NULL REFERENCES itam_asset_label_code(asset_id) ON DELETE RESTRICT,
  snapshot jsonb NOT NULL,
  reprint boolean NOT NULL,
  PRIMARY KEY(batch_id, asset_id)
);
CREATE INDEX itam_label_issue_asset_idx ON itam_label_issue(asset_id, batch_id);
CREATE TABLE itam_label_print_confirmation (
  batch_id uuid PRIMARY KEY REFERENCES itam_label_batch(id) ON DELETE RESTRICT,
  actor_id bigint NOT NULL,
  actor_name text NOT NULL,
  confirmed_at timestamptz NOT NULL DEFAULT now()
);
-- Los documentos emitidos son evidencia; confirmar impresión no modifica el original.
CREATE TRIGGER itam_label_batch_is_immutable BEFORE UPDATE OR DELETE ON itam_label_batch
FOR EACH ROW EXECUTE FUNCTION itam_identity_is_immutable();
CREATE TRIGGER itam_label_issue_is_immutable BEFORE UPDATE OR DELETE ON itam_label_issue
FOR EACH ROW EXECUTE FUNCTION itam_identity_is_immutable();
CREATE TRIGGER itam_label_confirmation_is_immutable BEFORE UPDATE OR DELETE ON itam_label_print_confirmation
FOR EACH ROW EXECUTE FUNCTION itam_identity_is_immutable();

-- Invalida también impresiones al editar desde inventario/importación antiguos.
-- El identificador permanece fijo; lo que queda obsoleto es la información impresa.
CREATE FUNCTION itam_invalidate_printed_label() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM itam_asset_label_code) THEN RETURN NEW; END IF;
  NEW.data := jsonb_set(NEW.data, '{activos}', COALESCE((
    SELECT jsonb_agg(CASE WHEN EXISTS (
      SELECT 1 FROM itam_asset_label_code l
      JOIN jsonb_array_elements(OLD.data->'activos') previous ON previous->>'id'=l.asset_id::text
      WHERE l.asset_id::text=current_asset->>'id' AND (
        ROW(previous->>'nombreVisible',previous->>'tipo',previous->>'marca',previous->>'modelo',previous->>'sitio',previous->>'tag')
          IS DISTINCT FROM ROW(current_asset->>'nombreVisible',current_asset->>'tipo',current_asset->>'marca',current_asset->>'modelo',current_asset->>'sitio',current_asset->>'tag')
        OR (SELECT s->>'name' FROM jsonb_array_elements(OLD.data#>'{catalogos,sucursales}') s WHERE s->>'code'=previous->>'sitio' LIMIT 1)
          IS DISTINCT FROM (SELECT s->>'name' FROM jsonb_array_elements(NEW.data#>'{catalogos,sucursales}') s WHERE s->>'code'=current_asset->>'sitio' LIMIT 1)
      )
    ) THEN jsonb_set(current_asset,'{etiquetaImpresa}','false'::jsonb) ELSE current_asset END ORDER BY position)
    FROM jsonb_array_elements(NEW.data->'activos') WITH ORDINALITY a(current_asset,position)
  ),'[]'::jsonb));
  RETURN NEW;
END;
$$;
CREATE TRIGGER itam_invalidate_printed_label BEFORE UPDATE OF data ON mesa_it_state
FOR EACH ROW EXECUTE FUNCTION itam_invalidate_printed_label();
