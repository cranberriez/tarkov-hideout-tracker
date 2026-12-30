-- One replaceable comparison baseline. History survives entity removal.
CREATE TABLE catalog_change_baseline (
  mode text NOT NULL CHECK (mode IN ('regular','pve','pvp-season')),
  bucket integer NOT NULL,
  digest text NOT NULL,
  payload text NOT NULL,
  PRIMARY KEY (mode, bucket)
);

CREATE TABLE catalog_changes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  mode text NOT NULL CHECK (mode IN ('regular','pve','pvp-season')),
  detected_at bigint NOT NULL,
  kind text NOT NULL,
  entity_id text NOT NULL,
  name text NOT NULL,
  action text NOT NULL CHECK (action IN ('added','modified','removed')),
  changes jsonb NOT NULL
);
CREATE INDEX catalog_changes_mode_id ON catalog_changes(mode, id DESC);
CREATE INDEX catalog_changes_kind_id ON catalog_changes(mode, kind, id DESC);
