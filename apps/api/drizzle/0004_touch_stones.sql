ALTER TABLE "parties" ADD COLUMN "touch_tolerance_bp" integer DEFAULT 40 NOT NULL;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "credit_touch_bp" integer;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "wastage_by_type_bp" jsonb;--> statement-breakpoint
ALTER TABLE "lots" ADD COLUMN "item_type" text DEFAULT 'plain' NOT NULL;--> statement-breakpoint
ALTER TABLE "lots" ADD COLUMN "touch_bp" integer;--> statement-breakpoint
ALTER TABLE "lots" ADD COLUMN "credit_touch_bp" integer;--> statement-breakpoint
ALTER TABLE "weighings" ADD COLUMN "touch_bp" integer;--> statement-breakpoint
ALTER TABLE "weighings" ADD COLUMN "slip_key" text;--> statement-breakpoint
ALTER TABLE "weighings" ADD COLUMN "slip_hash" text;--> statement-breakpoint
ALTER TABLE "weighings" ADD COLUMN "stone_count" integer;--> statement-breakpoint
ALTER TABLE "weighings" ADD COLUMN "stone_mg" integer;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "kind" text DEFAULT 'weight' NOT NULL;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "assay_centre" text;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "assay_touch_bp" integer;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "assay_note" text;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "assay_at" timestamp with time zone;--> statement-breakpoint
UPDATE "lots" SET "touch_bp" = "purity_ppt" * 10 WHERE "touch_bp" IS NULL;--> statement-breakpoint
UPDATE "lots" SET "item_type" = 'stone_set' WHERE "item_type" = 'plain' AND lower("item") LIKE '%stone%';
