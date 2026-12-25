-- Il ruolo dell'applicazione non è proprietario delle tabelle, quindi le policy valgono sempre.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'buildup_app') THEN CREATE ROLE buildup_app NOLOGIN; END IF;
  EXECUTE format('GRANT buildup_app TO %I', current_user);
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO buildup_app;
--> statement-breakpoint
CREATE FUNCTION current_organization() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.organization_id', true), '')::uuid $$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['client','invite','program','program_version','workout_session','set_log','set_log_revision',
    'sync_op','check_template','check','measurement','photo','consent','audit_log']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY organization_only ON %I TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO buildup_app', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Le revisioni e il registro degli accessi si possono solo aggiungere.
REVOKE UPDATE, DELETE ON set_log_revision, audit_log FROM buildup_app;
--> statement-breakpoint
ALTER TABLE exercise ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON exercise TO buildup_app;
--> statement-breakpoint
CREATE POLICY read_base_and_own ON exercise FOR SELECT TO buildup_app USING (organization_id IS NULL OR organization_id = current_organization());
--> statement-breakpoint
CREATE POLICY insert_own ON exercise FOR INSERT TO buildup_app WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
CREATE POLICY update_own ON exercise FOR UPDATE TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
ALTER TABLE organization ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, UPDATE ON organization TO buildup_app;
--> statement-breakpoint
CREATE POLICY own ON organization TO buildup_app USING (id = current_organization());
