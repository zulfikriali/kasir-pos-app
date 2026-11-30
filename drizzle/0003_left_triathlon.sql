ALTER TABLE "sales" ADD COLUMN "delivery" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "delivery_fee" integer DEFAULT 0 NOT NULL;