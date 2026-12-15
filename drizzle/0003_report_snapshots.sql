ALTER TABLE "digests" ADD COLUMN "recipient" text;--> statement-breakpoint
ALTER TABLE "digests" ADD COLUMN "report_data" jsonb;