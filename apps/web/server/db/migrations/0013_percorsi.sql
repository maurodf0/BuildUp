CREATE TABLE "client_goal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"exercise_id" text,
	"reps" integer DEFAULT 1 NOT NULL,
	"start" numeric(6, 2),
	"target" numeric(6, 2) NOT NULL,
	"starts_on" date NOT NULL,
	"due_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_path" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"path_id" uuid,
	"name" text NOT NULL,
	"starts_on" date NOT NULL,
	"weeks" integer NOT NULL,
	"steps" jsonb NOT NULL,
	"next_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"stopped_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "path_template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"weeks" integer NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "form_video" ADD COLUMN "moments" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "client_goal" ADD CONSTRAINT "client_goal_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_goal" ADD CONSTRAINT "client_goal_organization_id_client_id_client_organization_id_id_fk" FOREIGN KEY ("organization_id","client_id") REFERENCES "public"."client"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_path" ADD CONSTRAINT "client_path_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_path" ADD CONSTRAINT "client_path_path_id_path_template_id_fk" FOREIGN KEY ("path_id") REFERENCES "public"."path_template"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_path" ADD CONSTRAINT "client_path_organization_id_client_id_client_organization_id_id_fk" FOREIGN KEY ("organization_id","client_id") REFERENCES "public"."client"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "path_template" ADD CONSTRAINT "path_template_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_goal_client_id_due_on_index" ON "client_goal" USING btree ("client_id","due_on");--> statement-breakpoint
CREATE UNIQUE INDEX "one_open_path" ON "client_path" USING btree ("client_id") WHERE stopped_at is null;--> statement-breakpoint
CREATE INDEX "client_path_organization_id_next_on_index" ON "client_path" USING btree ("organization_id","next_on");--> statement-breakpoint
CREATE INDEX "path_template_organization_id_index" ON "path_template" USING btree ("organization_id");
--> statement-breakpoint
ALTER TABLE "path_template" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "client_path" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "client_goal" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['path_template','client_path','client_goal'] LOOP
    EXECUTE format('CREATE POLICY organization_only ON %I TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO buildup_app', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['client_path','client_goal'] LOOP
    EXECUTE format('CREATE POLICY own_clients ON %I AS RESTRICTIVE TO buildup_app USING (current_coach() IS NULL OR client_id IN (SELECT id FROM client)) WITH CHECK (current_coach() IS NULL OR client_id IN (SELECT id FROM client))', t);
  END LOOP;
END $$;
