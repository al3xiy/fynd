CREATE TABLE "lead_discovery_log" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"name" text NOT NULL,
	"website" text,
	"location_text" text DEFAULT '' NOT NULL,
	"source_kind" text DEFAULT 'SEARCH' NOT NULL,
	"outcome" text DEFAULT 'DISCOVERED' NOT NULL,
	"run_id" text,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_discovery_log" ADD CONSTRAINT "lead_discovery_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lead_discovery_user_dedupe_idx" ON "lead_discovery_log" USING btree ("user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "lead_discovery_user_idx" ON "lead_discovery_log" USING btree ("user_id");