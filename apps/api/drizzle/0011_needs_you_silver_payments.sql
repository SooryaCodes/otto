-- Needs you: an alert or draft whose subject was decided elsewhere (he said OK, the guardian agreed,
-- the dispute closed) is resolved, with the reason, instead of waiting for the owner to reject it.
ALTER TABLE "agent_actions" ADD COLUMN "resolved_why" text;--> statement-breakpoint
-- Silver has its own labour rate per gram. Null: none agreed yet, so silver lots carry no labour.
-- A lot keeps the silver rate it was issued with, like its other terms.
ALTER TABLE "parties" ADD COLUMN "silver_labour_paise_per_gram" integer;--> statement-breakpoint
ALTER TABLE "lots" ADD COLUMN "silver_labour_paise_per_gram" integer;--> statement-breakpoint
ALTER TABLE "parties" ADD CONSTRAINT "parties_silver_labour_not_negative" CHECK ("parties"."silver_labour_paise_per_gram" IS NULL OR "parties"."silver_labour_paise_per_gram" >= 0);--> statement-breakpoint
-- A payment against an approved settlement is a money entry of kind 'payment': the karigar confirms
-- it like any other, and it is never netted against a later settlement.
ALTER TABLE "money_entries" ADD COLUMN "settlement_id" text;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "mode" text;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "reference" text;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "tds_paise" bigint;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_settlement_id_settlements_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."settlements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_payment_shape" CHECK ((("money_entries"."kind" = 'payment') = ("money_entries"."settlement_id" IS NOT NULL)) AND (("money_entries"."kind" = 'payment') = ("money_entries"."mode" IS NOT NULL)));--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_tds_not_negative" CHECK ("money_entries"."tds_paise" IS NULL OR "money_entries"."tds_paise" >= 0);--> statement-breakpoint
CREATE INDEX "money_entries_settlement" ON "money_entries" USING btree ("settlement_id");--> statement-breakpoint
-- Locked means locked for a payment too: once he confirms it, its settlement, mode, reference and TDS stay.
CREATE OR REPLACE FUNCTION "otto_money_locked"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP = 'DELETE' THEN
		IF OLD."workshop_id" = 'ws_demo' OR OLD."status" <> 'locked' THEN
			RETURN OLD;
		END IF;
		RAISE EXCEPTION 'A locked money entry is never deleted. A correction is a new entry both sides confirm.';
	END IF;
	IF OLD."status" = 'locked' AND (
		NEW."status" IS DISTINCT FROM OLD."status"
		OR NEW."amount_paise" IS DISTINCT FROM OLD."amount_paise"
		OR NEW."kind" IS DISTINCT FROM OLD."kind"
		OR NEW."date" IS DISTINCT FROM OLD."date"
		OR NEW."party_id" IS DISTINCT FROM OLD."party_id"
		OR NEW."workshop_id" IS DISTINCT FROM OLD."workshop_id"
		OR NEW."locked_at" IS DISTINCT FROM OLD."locked_at"
		OR NEW."settlement_id" IS DISTINCT FROM OLD."settlement_id"
		OR NEW."mode" IS DISTINCT FROM OLD."mode"
		OR NEW."reference" IS DISTINCT FROM OLD."reference"
		OR NEW."tds_paise" IS DISTINCT FROM OLD."tds_paise"
	) THEN
		RAISE EXCEPTION 'A locked money entry is never changed. A correction is a new entry both sides confirm.';
	END IF;
	RETURN NEW;
END
$$;
