ALTER TABLE "client" ADD COLUMN "habits_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "client" ADD COLUMN "weekly_workouts" integer;--> statement-breakpoint
-- Per gli obiettivi già impostati si parte dal primo dato segnato, altrimenti da adesso: mai da una data inventata.
UPDATE "client" c SET habits_since = coalesce((SELECT min(d.day)::timestamptz FROM daily_log d WHERE d.client_id = c.id AND d.kind IN ('steps', 'sleep', 'water')), now()) WHERE c.habits IS NOT NULL;
