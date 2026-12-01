CREATE TABLE "away_periods" (
	"id" text PRIMARY KEY NOT NULL,
	"workshop_id" text NOT NULL,
	"party_id" text NOT NULL,
	"from_date" text NOT NULL,
	"to_date" text NOT NULL,
	"status" text NOT NULL,
	"set_by" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "hallmark_trips" (
	"id" text PRIMARY KEY NOT NULL,
	"workshop_id" text NOT NULL,
	"centre" text NOT NULL,
	"lot_id" text,
	"pieces" integer,
	"sent_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone,
	"receipt_photo_key" text,
	"receipt_photo_hash" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "voice_receipts" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "kind" text DEFAULT 'text' NOT NULL;--> statement-breakpoint
ALTER TABLE "lots" ADD COLUMN "work_days" integer;--> statement-breakpoint
UPDATE "lots" SET "work_days" = GREATEST(0, "due_date"::date - ("created_at" AT TIME ZONE 'Asia/Kolkata')::date) WHERE "due_date" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "away_periods" ADD CONSTRAINT "away_periods_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "away_periods" ADD CONSTRAINT "away_periods_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hallmark_trips" ADD CONSTRAINT "hallmark_trips_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hallmark_trips" ADD CONSTRAINT "hallmark_trips_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "away_periods_party" ON "away_periods" USING btree ("workshop_id","party_id");--> statement-breakpoint
CREATE INDEX "hallmark_trips_workshop" ON "hallmark_trips" USING btree ("workshop_id","sent_at");--> statement-breakpoint
CREATE INDEX "hallmark_trips_lot" ON "hallmark_trips" USING btree ("lot_id");
