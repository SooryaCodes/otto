CREATE TABLE "settlements" (
	"id" text PRIMARY KEY NOT NULL,
	"workshop_id" text NOT NULL,
	"party_id" text NOT NULL,
	"lot_ids" jsonb NOT NULL,
	"data" jsonb NOT NULL,
	"labour_paise" bigint NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"karigar_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "wastage_is_wage" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;