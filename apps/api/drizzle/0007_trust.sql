ALTER TABLE "parties" ADD COLUMN "under_18" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "guardian_name" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "guardian_whatsapp" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "guardian_status" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "guardian_decided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "guardian_last_inbound_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "guardian_opt_in_status" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "guardian_opt_in_phone" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "opt_in_status" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "opt_in_phone" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "opt_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "opt_in_channel" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "opt_in_version" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "notice_version" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "notice_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "last_inbound_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN "lang" text;--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN "text_version" text;--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN "text_sha256" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "purpose" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "template" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "lot_id" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "in_reply_to" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "recipient" text DEFAULT 'self' NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "media_key" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "media_sha256" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "media_mime" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "media_bytes" integer;--> statement-breakpoint
UPDATE "messages" SET "lot_id" = "weighings"."lot_id" FROM "weighings" WHERE "weighings"."id" = "messages"."weighing_id";--> statement-breakpoint
CREATE INDEX "messages_lot" ON "messages" USING btree ("lot_id");--> statement-breakpoint
CREATE INDEX "messages_workshop_created" ON "messages" USING btree ("workshop_id","created_at");--> statement-breakpoint
CREATE TABLE "privacy_acks" (
	"id" text PRIMARY KEY NOT NULL,
	"workshop_id" text NOT NULL,
	"party_id" text NOT NULL,
	"kind" text NOT NULL,
	"subject" text DEFAULT 'self' NOT NULL,
	"decision" text NOT NULL,
	"version" text NOT NULL,
	"lang" text NOT NULL,
	"text" text NOT NULL,
	"text_sha256" text NOT NULL,
	"channel" text NOT NULL,
	"phone" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "privacy_acks" ADD CONSTRAINT "privacy_acks_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "privacy_acks" ADD CONSTRAINT "privacy_acks_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "privacy_acks_party" ON "privacy_acks" USING btree ("party_id");--> statement-breakpoint
CREATE TABLE "grievances" (
	"id" text PRIMARY KEY NOT NULL,
	"workshop_id" text NOT NULL,
	"party_id" text NOT NULL,
	"lot_id" text,
	"text" text NOT NULL,
	"via" text NOT NULL,
	"message_id" text,
	"status" text DEFAULT 'open' NOT NULL,
	"due_date" text NOT NULL,
	"answer" text,
	"answered_at" timestamp with time zone,
	"answered_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "grievances" ADD CONSTRAINT "grievances_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grievances" ADD CONSTRAINT "grievances_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grievances_workshop_status" ON "grievances" USING btree ("workshop_id","status");--> statement-breakpoint
-- Retention (DPDP Rules 2025): logs are kept at least one year. Events are the hash chain and are never
-- changed or deleted. Only the sample workshop (ws_demo), which is rebuilt on every demo reset, is exempt.
CREATE OR REPLACE FUNCTION "otto_events_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF OLD."workshop_id" = 'ws_demo' THEN
		IF TG_OP = 'DELETE' THEN
			RETURN OLD;
		END IF;
		RETURN NEW;
	END IF;
	RAISE EXCEPTION 'Events are append-only: they are never changed or deleted';
END
$$;--> statement-breakpoint
CREATE TRIGGER "events_append_only" BEFORE UPDATE OR DELETE ON "events" FOR EACH ROW EXECUTE FUNCTION "otto_events_append_only"();--> statement-breakpoint
CREATE OR REPLACE FUNCTION "otto_keep_one_year"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF OLD."workshop_id" IS NOT DISTINCT FROM 'ws_demo' THEN
		RETURN OLD;
	END IF;
	IF OLD."created_at" > now() - interval '1 year' THEN
		RAISE EXCEPTION '% rows are kept for at least one year', TG_TABLE_NAME;
	END IF;
	RETURN OLD;
END
$$;--> statement-breakpoint
CREATE TRIGGER "messages_keep_one_year" BEFORE DELETE ON "messages" FOR EACH ROW EXECUTE FUNCTION "otto_keep_one_year"();--> statement-breakpoint
CREATE TRIGGER "ai_calls_keep_one_year" BEFORE DELETE ON "ai_calls" FOR EACH ROW EXECUTE FUNCTION "otto_keep_one_year"();--> statement-breakpoint
CREATE TRIGGER "privacy_acks_keep_one_year" BEFORE DELETE ON "privacy_acks" FOR EACH ROW EXECUTE FUNCTION "otto_keep_one_year"();--> statement-breakpoint
CREATE TRIGGER "grievances_keep_one_year" BEFORE DELETE ON "grievances" FOR EACH ROW EXECUTE FUNCTION "otto_keep_one_year"();
