ALTER TABLE "lots" ADD COLUMN "wastage_bp" integer;--> statement-breakpoint
ALTER TABLE "lots" ADD COLUMN "labour_paise_per_gram" integer;--> statement-breakpoint
UPDATE "lots" SET "wastage_bp" = "parties"."wastage_bp", "labour_paise_per_gram" = "parties"."labour_paise_per_gram" FROM "parties" WHERE "parties"."id" = "lots"."karigar_id";
