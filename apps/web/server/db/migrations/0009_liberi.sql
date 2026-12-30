CREATE TABLE "review" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"text" text,
	"shown_name" text,
	"consent_version" text,
	"sent_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	CONSTRAINT "review_client_id_unique" UNIQUE("client_id")
);
--> statement-breakpoint
CREATE TABLE "saved_block" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"blocks" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "client" ADD COLUMN "free_workouts" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "kind" text DEFAULT 'coach' NOT NULL;--> statement-breakpoint
ALTER TABLE "review" ADD CONSTRAINT "review_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review" ADD CONSTRAINT "review_organization_id_client_id_client_organization_id_id_fk" FOREIGN KEY ("organization_id","client_id") REFERENCES "public"."client"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_block" ADD CONSTRAINT "saved_block_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "review_organization_id_published_at_index" ON "review" USING btree ("organization_id","published_at");--> statement-breakpoint
CREATE INDEX "saved_block_organization_id_name_index" ON "saved_block" USING btree ("organization_id","name");
--> statement-breakpoint
ALTER TABLE "review" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "review" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "review" TO buildup_app;

--> statement-breakpoint
ALTER TABLE "saved_block" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "saved_block" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "saved_block" TO buildup_app;
