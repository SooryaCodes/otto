ALTER TABLE "hallmark_trips" ADD COLUMN "metal" text DEFAULT 'gold' NOT NULL;--> statement-breakpoint
ALTER TABLE "hallmark_trips" ADD COLUMN "purity_ppt" integer;--> statement-breakpoint
ALTER TABLE "hallmark_trips" ADD COLUMN "sent_mg" integer;--> statement-breakpoint
ALTER TABLE "hallmark_trips" ADD COLUMN "back_mg" integer;--> statement-breakpoint
ALTER TABLE "hallmark_trips" ADD COLUMN "challan_number" text;--> statement-breakpoint
INSERT INTO "hallmark_trips" ("id", "workshop_id", "centre", "lot_id", "pieces", "sent_at", "received_at", "created_by", "created_at", "metal", "purity_ppt", "sent_mg", "back_mg", "challan_number")
SELECT "id", "workshop_id", "centre", "lot_id", "pieces", ("sent_on" || 'T12:00:00+05:30')::timestamptz, CASE WHEN "back_on" IS NULL THEN NULL ELSE ("back_on" || 'T12:00:00+05:30')::timestamptz END, "created_by", "created_at", "metal", "purity_ppt", "sent_mg", "back_mg", "challan_number"
FROM "hallmark_weights"
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
ALTER TABLE "huids" DROP CONSTRAINT "huids_trip_id_hallmark_weights_id_fk";--> statement-breakpoint
ALTER TABLE "huids" ADD CONSTRAINT "huids_trip_id_hallmark_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."hallmark_trips"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
DROP TABLE "hallmark_weights";
