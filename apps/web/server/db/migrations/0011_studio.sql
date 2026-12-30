CREATE TABLE "client_group" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"coach_id" text NOT NULL,
	"name" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"template_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_group_org_id" UNIQUE("organization_id","id")
);
--> statement-breakpoint
CREATE TABLE "coach_invite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coach_invite_code_hash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "group_attendance" (
	"event_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"answer" text,
	"present" boolean,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_attendance_event_id_client_id_pk" PRIMARY KEY("event_id","client_id")
);
--> statement-breakpoint
CREATE TABLE "group_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"series_id" uuid NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"minutes" integer NOT NULL,
	"place" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_event_org_id" UNIQUE("organization_id","id")
);
--> statement-breakpoint
CREATE TABLE "group_member" (
	"group_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_member_group_id_client_id_pk" PRIMARY KEY("group_id","client_id")
);
--> statement-breakpoint
ALTER TABLE "client_group" ADD CONSTRAINT "client_group_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_group" ADD CONSTRAINT "client_group_template_id_program_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."program"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coach_invite" ADD CONSTRAINT "coach_invite_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_attendance" ADD CONSTRAINT "group_attendance_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_attendance" ADD CONSTRAINT "group_attendance_organization_id_client_id_client_organization_id_id_fk" FOREIGN KEY ("organization_id","client_id") REFERENCES "public"."client"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_attendance" ADD CONSTRAINT "group_attendance_organization_id_event_id_group_event_organization_id_id_fk" FOREIGN KEY ("organization_id","event_id") REFERENCES "public"."group_event"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_event" ADD CONSTRAINT "group_event_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_event" ADD CONSTRAINT "group_event_organization_id_group_id_client_group_organization_id_id_fk" FOREIGN KEY ("organization_id","group_id") REFERENCES "public"."client_group"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_member" ADD CONSTRAINT "group_member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_member" ADD CONSTRAINT "group_member_organization_id_client_id_client_organization_id_id_fk" FOREIGN KEY ("organization_id","client_id") REFERENCES "public"."client"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_member" ADD CONSTRAINT "group_member_organization_id_group_id_client_group_organization_id_id_fk" FOREIGN KEY ("organization_id","group_id") REFERENCES "public"."client_group"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "group_attendance_client_id_index" ON "group_attendance" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "group_event_group_id_starts_at_index" ON "group_event" USING btree ("group_id","starts_at");--> statement-breakpoint
CREATE INDEX "group_member_client_id_index" ON "group_member" USING btree ("client_id");
--> statement-breakpoint
ALTER TABLE "coach_invite" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "coach_invite" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "coach_invite" TO buildup_app;
--> statement-breakpoint
ALTER TABLE "client_group" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "client_group" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "client_group" TO buildup_app;
--> statement-breakpoint
ALTER TABLE "group_member" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "group_member" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "group_member" TO buildup_app;
--> statement-breakpoint
ALTER TABLE "group_event" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "group_event" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "group_event" TO buildup_app;
--> statement-breakpoint
ALTER TABLE "group_attendance" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "group_attendance" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "group_attendance" TO buildup_app;
--> statement-breakpoint
-- Un collaboratore vede solo i clienti che segue. Vuoto per il titolare, per i clienti e per i lavori in background.
CREATE FUNCTION current_coach() RETURNS text LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.coach_id', true), '') $$;
--> statement-breakpoint
CREATE POLICY own_clients ON "client" AS RESTRICTIVE TO buildup_app USING (current_coach() IS NULL OR coach_id = current_coach()) WITH CHECK (current_coach() IS NULL OR coach_id = current_coach());
--> statement-breakpoint
-- Tutto ciò che appartiene a un cliente segue la stessa regola: la sottoquery passa dalla policy qui sopra.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['invite','program','program_version','workout_session','set_log','set_log_revision','sync_op','check','measurement','activity',
    'nutrition_target','photo','consent','client_package','daily_log','progression_decision','form_video','device','pain_report','skinfold','review','client_max',
    'group_member','group_attendance']
  LOOP
    EXECUTE format('CREATE POLICY own_clients ON %I AS RESTRICTIVE TO buildup_app USING (current_coach() IS NULL OR client_id IS NULL OR client_id IN (SELECT id FROM client)) WITH CHECK (current_coach() IS NULL OR client_id IS NULL OR client_id IN (SELECT id FROM client))', t);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE POLICY own_groups ON "client_group" AS RESTRICTIVE TO buildup_app USING (current_coach() IS NULL OR coach_id = current_coach()) WITH CHECK (current_coach() IS NULL OR coach_id = current_coach());
--> statement-breakpoint
CREATE POLICY own_groups ON "group_event" AS RESTRICTIVE TO buildup_app USING (current_coach() IS NULL OR group_id IN (SELECT id FROM client_group)) WITH CHECK (current_coach() IS NULL OR group_id IN (SELECT id FROM client_group));
--> statement-breakpoint
CREATE POLICY own_groups ON "group_member" AS RESTRICTIVE TO buildup_app USING (current_coach() IS NULL OR group_id IN (SELECT id FROM client_group)) WITH CHECK (current_coach() IS NULL OR group_id IN (SELECT id FROM client_group));
--> statement-breakpoint
-- Richieste, visite e inviti ai collaboratori sono del titolare.
CREATE POLICY owner_only ON "lead" AS RESTRICTIVE TO buildup_app USING (current_coach() IS NULL);
--> statement-breakpoint
CREATE POLICY owner_only ON "page_visit" AS RESTRICTIVE TO buildup_app USING (current_coach() IS NULL);
--> statement-breakpoint
CREATE POLICY owner_only ON "coach_invite" AS RESTRICTIVE TO buildup_app USING (current_coach() IS NULL);
--> statement-breakpoint
ALTER TABLE "member" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "member" TO buildup_app USING (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, DELETE ON "member" TO buildup_app;
--> statement-breakpoint
-- Dei colleghi servono nome ed email, nient'altro.
ALTER TABLE "user" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY colleagues ON "user" FOR SELECT TO buildup_app USING (id IN (SELECT user_id FROM member));
--> statement-breakpoint
GRANT SELECT (id, name, email) ON "user" TO buildup_app;
