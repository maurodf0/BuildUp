CREATE TABLE "lead" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"goal" text DEFAULT '' NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'diretto' NOT NULL,
	"state" text DEFAULT 'new' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"next_on" date,
	"client_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "page_visit" (
	"organization_id" uuid NOT NULL,
	"day" date NOT NULL,
	"source" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "page_visit_organization_id_day_source_pk" PRIMARY KEY("organization_id","day","source")
);
--> statement-breakpoint
CREATE TABLE "profile" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"accent" text,
	"logo" text,
	"contact" jsonb NOT NULL,
	"slug" text,
	"published" boolean DEFAULT false NOT NULL,
	"page" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "client" ADD COLUMN "phone" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "client" ADD COLUMN "tags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "client" ADD COLUMN "renews_on" date;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "plan" text;--> statement-breakpoint
ALTER TABLE "lead" ADD CONSTRAINT "lead_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead" ADD CONSTRAINT "lead_client_id_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_visit" ADD CONSTRAINT "page_visit_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_organization_id_created_at_index" ON "lead" USING btree ("organization_id","created_at");--> statement-breakpoint
ALTER TABLE "lead" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "lead" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "lead" TO buildup_app;
--> statement-breakpoint
ALTER TABLE "page_visit" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "page_visit" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "page_visit" TO buildup_app;
--> statement-breakpoint
ALTER TABLE "profile" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY organization_only ON "profile" TO buildup_app USING (organization_id = current_organization()) WITH CHECK (organization_id = current_organization());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "profile" TO buildup_app;
