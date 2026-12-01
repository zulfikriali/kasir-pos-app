ALTER TABLE "products" ADD COLUMN "tengkulak_price" integer;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "buyer_type" text DEFAULT 'umum' NOT NULL;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "delivery_unit_fee" integer;