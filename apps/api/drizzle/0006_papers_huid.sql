CREATE TABLE "workshop_paper_settings" (
	"workshop_id" text PRIMARY KEY NOT NULL,
	"pin_code" text,
	"gold_rate_paise_per_gram" integer,
	"gold_rate_purity_ppt" integer DEFAULT 916 NOT NULL,
	"silver_rate_paise_per_gram" integer,
	"silver_rate_purity_ppt" integer DEFAULT 999 NOT NULL,
	"rate_date" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hallmark_weights" (
	"id" text PRIMARY KEY NOT NULL,
	"workshop_id" text NOT NULL,
	"lot_id" text,
	"centre" text NOT NULL,
	"metal" text DEFAULT 'gold' NOT NULL,
	"purity_ppt" integer NOT NULL,
	"pieces" integer NOT NULL,
	"sent_mg" integer NOT NULL,
	"sent_on" text NOT NULL,
	"back_mg" integer,
	"back_on" text,
	"challan_number" text,
	"status" text DEFAULT 'sent' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "huids" (
	"id" text PRIMARY KEY NOT NULL,
	"workshop_id" text NOT NULL,
	"lot_id" text NOT NULL,
	"trip_id" text,
	"huid" text NOT NULL,
	"metal" text DEFAULT 'gold' NOT NULL,
	"purity_ppt" integer NOT NULL,
	"article" text NOT NULL,
	"weight_mg" integer,
	"centre" text,
	"receipt_photo_key" text,
	"receipt_photo_sha256" text,
	"status" text DEFAULT 'in_stock' NOT NULL,
	"sold_to" text,
	"document_id" text,
	"status_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workshop_paper_settings" ADD CONSTRAINT "workshop_paper_settings_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hallmark_weights" ADD CONSTRAINT "hallmark_weights_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hallmark_weights" ADD CONSTRAINT "hallmark_weights_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "huids" ADD CONSTRAINT "huids_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "huids" ADD CONSTRAINT "huids_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "huids" ADD CONSTRAINT "huids_trip_id_hallmark_weights_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."hallmark_weights"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "huids_workshop_huid" ON "huids" USING btree ("workshop_id","huid");--> statement-breakpoint
CREATE INDEX "huids_lot" ON "huids" USING btree ("lot_id");--> statement-breakpoint
CREATE INDEX "hallmark_weights_workshop" ON "hallmark_weights" USING btree ("workshop_id","status");
