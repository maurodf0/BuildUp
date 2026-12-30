CREATE TABLE "client_max" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"exercise_id" text NOT NULL,
	"weight_kg" numeric(6, 2) NOT NULL,
	"measured_on" date NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "client_max" ADD CONSTRAINT "client_max_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_max" ADD CONSTRAINT "client_max_organization_id_client_id_client_organization_id_id_fk" FOREIGN KEY ("organization_id","client_id") REFERENCES "public"."client"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_max_client_id_exercise_id_created_at_index" ON "client_max" USING btree ("client_id","exercise_id","created_at");
--> statement-breakpoint
ALTER TABLE "client_max" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "client_max" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "client_max" TO buildup_app;
