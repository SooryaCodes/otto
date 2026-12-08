-- A dispute closed with an agreed weight or touch no longer locks the disputed weighing. What both
-- agreed is a new weighing the karigar confirms like any other; the dispute points at it.
ALTER TABLE "disputes" ADD COLUMN "correction_weighing_id" text;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_correction_weighing_id_weighings_id_fk" FOREIGN KEY ("correction_weighing_id") REFERENCES "public"."weighings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Locked means locked, in the database too. A weighing or money entry signed by both sides keeps
-- every value it was signed with, and stays locked; signatures are never changed or taken away.
-- Only the sample workshop (ws_demo), rebuilt on every demo reset, may be deleted.
CREATE OR REPLACE FUNCTION "otto_weighing_locked"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP = 'DELETE' THEN
		IF OLD."workshop_id" = 'ws_demo' OR OLD."status" <> 'locked' THEN
			RETURN OLD;
		END IF;
		RAISE EXCEPTION 'A locked weighing is never deleted. A correction is a new entry both sides confirm.';
	END IF;
	IF OLD."status" = 'locked' AND (
		NEW."status" IS DISTINCT FROM OLD."status"
		OR NEW."weight_mg" IS DISTINCT FROM OLD."weight_mg"
		OR NEW."touch_bp" IS DISTINCT FROM OLD."touch_bp"
		OR NEW."stone_mg" IS DISTINCT FROM OLD."stone_mg"
		OR NEW."stone_count" IS DISTINCT FROM OLD."stone_count"
		OR NEW."direction" IS DISTINCT FROM OLD."direction"
		OR NEW."kind" IS DISTINCT FROM OLD."kind"
		OR NEW."lot_id" IS DISTINCT FROM OLD."lot_id"
		OR NEW."workshop_id" IS DISTINCT FROM OLD."workshop_id"
		OR NEW."photo_key" IS DISTINCT FROM OLD."photo_key"
		OR NEW."photo_hash" IS DISTINCT FROM OLD."photo_hash"
		OR NEW."slip_hash" IS DISTINCT FROM OLD."slip_hash"
		OR NEW."locked_at" IS DISTINCT FROM OLD."locked_at"
	) THEN
		RAISE EXCEPTION 'A locked weighing is never changed. A correction is a new entry both sides confirm.';
	END IF;
	RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER "weighings_locked" BEFORE UPDATE OR DELETE ON "weighings" FOR EACH ROW EXECUTE FUNCTION "otto_weighing_locked"();--> statement-breakpoint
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
	) THEN
		RAISE EXCEPTION 'A locked money entry is never changed. A correction is a new entry both sides confirm.';
	END IF;
	RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER "money_entries_locked" BEFORE UPDATE OR DELETE ON "money_entries" FOR EACH ROW EXECUTE FUNCTION "otto_money_locked"();--> statement-breakpoint
-- A signature, once given, stays as it was given. Sample workshop rows may be deleted on reset.
CREATE OR REPLACE FUNCTION "otto_confirmations_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	ws text;
BEGIN
	IF TG_OP = 'DELETE' THEN
		SELECT "workshop_id" INTO ws FROM "weighings" WHERE "id" = OLD."weighing_id";
		IF ws IS NULL THEN
			SELECT "workshop_id" INTO ws FROM "money_entries" WHERE "id" = OLD."money_entry_id";
		END IF;
		IF ws = 'ws_demo' THEN
			RETURN OLD;
		END IF;
	END IF;
	RAISE EXCEPTION 'Confirmations are append-only: a signature is never changed or taken away';
END
$$;--> statement-breakpoint
CREATE TRIGGER "confirmations_append_only" BEFORE UPDATE OR DELETE ON "confirmations" FOR EACH ROW EXECUTE FUNCTION "otto_confirmations_append_only"();
