CREATE TABLE "pain_report" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"session_id" uuid,
	"exercise_id" text,
	"exercise_name" text NOT NULL,
	"area" text NOT NULL,
	"level" integer NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"handled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "skinfold" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"measured_on" date NOT NULL,
	"values" jsonb NOT NULL,
	CONSTRAINT "skinfold_client_id_measured_on_unique" UNIQUE("client_id","measured_on")
);
--> statement-breakpoint
ALTER TABLE "client" ADD COLUMN "person" jsonb;--> statement-breakpoint
ALTER TABLE "client" ADD COLUMN "limits" jsonb;--> statement-breakpoint
ALTER TABLE "client" ADD COLUMN "phases" jsonb;--> statement-breakpoint
ALTER TABLE "program" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "set_log" ADD COLUMN "rir" integer;--> statement-breakpoint
ALTER TABLE "set_log" ADD COLUMN "extra" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "set_log_revision" ADD COLUMN "detail" jsonb;--> statement-breakpoint
ALTER TABLE "pain_report" ADD CONSTRAINT "pain_report_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pain_report" ADD CONSTRAINT "pain_report_organization_id_client_id_client_organization_id_id_fk" FOREIGN KEY ("organization_id","client_id") REFERENCES "public"."client"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skinfold" ADD CONSTRAINT "skinfold_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skinfold" ADD CONSTRAINT "skinfold_organization_id_client_id_client_organization_id_id_fk" FOREIGN KEY ("organization_id","client_id") REFERENCES "public"."client"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pain_report_client_id_at_index" ON "pain_report" USING btree ("client_id","at");
--> statement-breakpoint
ALTER TABLE "pain_report" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "pain_report" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "pain_report" TO buildup_app;
--> statement-breakpoint
ALTER TABLE "skinfold" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "skinfold" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "skinfold" TO buildup_app;
