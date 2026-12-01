CREATE TABLE "money_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"workshop_id" text NOT NULL,
	"party_id" text NOT NULL,
	"client_id" text,
	"kind" text NOT NULL,
	"amount_paise" bigint NOT NULL,
	"date" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"dispute_note" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	CONSTRAINT "money_entries_amount_positive" CHECK ("money_entries"."amount_paise" > 0)
);
--> statement-breakpoint
CREATE TABLE "number_changes" (
	"id" text PRIMARY KEY NOT NULL,
	"workshop_id" text NOT NULL,
	"party_id" text NOT NULL,
	"from_number" text,
	"to_number" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"via" text,
	"reason" text,
	"requested_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "money_entries_client" ON "money_entries" USING btree ("workshop_id","client_id");--> statement-breakpoint
CREATE INDEX "money_entries_party" ON "money_entries" USING btree ("party_id","status");--> statement-breakpoint
ALTER TABLE "number_changes" ADD CONSTRAINT "number_changes_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "number_changes" ADD CONSTRAINT "number_changes_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "number_changes_party" ON "number_changes" USING btree ("party_id","status");--> statement-breakpoint
ALTER TABLE "confirmations" ALTER COLUMN "weighing_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "confirmations" ADD COLUMN "money_entry_id" text;--> statement-breakpoint
ALTER TABLE "confirmations" ADD CONSTRAINT "confirmations_money_entry_id_money_entries_id_fk" FOREIGN KEY ("money_entry_id") REFERENCES "public"."money_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "confirmations" ADD CONSTRAINT "confirmations_one_subject" CHECK (num_nonnulls("confirmations"."weighing_id", "confirmations"."money_entry_id") = 1);
