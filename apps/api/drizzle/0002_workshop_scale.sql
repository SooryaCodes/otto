ALTER TABLE "workshops" ADD COLUMN "scale_decimals" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "workshops" ADD COLUMN "scale_capacity_mg" integer DEFAULT 6000000 NOT NULL;